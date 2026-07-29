const express = require("express");
const router = express.Router();
const Sale = require("../models/Sale");
const Product = require("../models/Product");
const Outlet = require("../models/Outlet");
const protect = require("../middleware/auth");
const { isDbReady, inMemoryStore, generateId } = require("../config/store");

// GET /api/sales
router.get("/", protect, async (req, res) => {
  try {
    if (isDbReady()) {
      const sales = await Sale.find()
        .populate("outlet", "name city")
        .populate("product", "name sku price")
        .sort({ date: -1, createdAt: -1 });

      return res.json(sales);
    }

    if (!inMemoryStore.sales) {
      inMemoryStore.sales = [];
    }

    // Sort descending by date
    const sortedSales = [...inMemoryStore.sales].sort(
      (a, b) => new Date(b.date || b.saleDate || 0) - new Date(a.date || a.saleDate || 0)
    );

    res.json(sortedSales);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/sales/analytics
router.get("/analytics", protect, async (req, res) => {
  try {
    if (isDbReady()) {
      const [sales, products, outlets] = await Promise.all([
        Sale.find(),
        Product.find(),
        Outlet.find(),
      ]);

      const totalRevenue = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
      const totalSalesCount = sales.length;
      const lowStockCount = products.filter((p) => {
        const totalStock = p.stockLevel !== undefined ? p.stockLevel : (p.stock && p.stock.length > 0 ? p.stock.reduce((st, s) => st + s.quantity, 0) : 0);
        return totalStock <= (p.lowStockAlertThreshold || p.minStockThreshold || 10);
      }).length;

      // Group sales by outlet
      const outletMap = {};
      sales.forEach((s) => {
        const oId = s.outlet ? s.outlet.toString() : (s.outletId || "unknown");
        outletMap[oId] = (outletMap[oId] || 0) + (s.totalAmount || 0);
      });

      const salesByOutlet = Object.entries(outletMap).map(([oId, total]) => {
        const found = outlets.find((o) => o._id.toString() === oId);
        return {
          outletId: oId,
          outletName: found ? found.name : "Metro Outlet",
          totalSales: total,
          name: found ? found.name : "Metro Outlet",
          sales: total,
        };
      });

      // Group sales by category
      const categoryMap = {};
      sales.forEach((s) => {
        if (s.items && s.items.length > 0) {
          s.items.forEach((item) => {
            const prod = products.find((p) => p._id.toString() === (item.productId || (item.product && item.product.toString())));
            const cat = prod ? prod.category : "General";
            categoryMap[cat] = (categoryMap[cat] || 0) + (item.subtotal || item.unitPrice * item.quantity || 0);
          });
        }
      });

      const salesByCategory = Object.entries(categoryMap).map(([category, total]) => ({
        category,
        totalSales: total,
        name: category,
        sales: total,
      }));

      return res.json({
        totalRevenue,
        totalSalesCount,
        lowStockCount,
        activeOutletsCount: outlets.length,
        salesByOutlet,
        salesByCategory,
      });
    }

    // In-memory fallback analytics
    const sales = inMemoryStore.sales || [];
    const products = inMemoryStore.products || [];
    const outlets = inMemoryStore.outlets || [];

    const totalRevenue = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
    const lowStockCount = products.filter((p) => (p.stockLevel || 0) <= (p.lowStockAlertThreshold || 10)).length;

    const outletMap = {};
    sales.forEach((s) => {
      const oId = s.outletId || s.outlet || "unknown";
      outletMap[oId] = (outletMap[oId] || 0) + (s.totalAmount || 0);
    });

    const salesByOutlet = Object.entries(outletMap).map(([oId, total]) => {
      const found = outlets.find((o) => o._id === oId);
      return {
        outletId: oId,
        outletName: found ? found.name : "Metro Outlet",
        totalSales: total,
        name: found ? found.name : "Metro Outlet",
        sales: total,
      };
    });

    const categoryMap = {};
    sales.forEach((s) => {
      if (s.items) {
        s.items.forEach((item) => {
          const prod = products.find((p) => p._id === item.productId);
          const cat = prod ? prod.category : "General";
          categoryMap[cat] = (categoryMap[cat] || 0) + (item.subtotal || 0);
        });
      }
    });

    const salesByCategory = Object.entries(categoryMap).map(([cat, total]) => ({
      category: cat,
      totalSales: total,
      name: cat,
      sales: total,
    }));

    res.json({
      totalRevenue,
      totalSalesCount: sales.length,
      lowStockCount,
      activeOutletsCount: outlets.length,
      salesByOutlet,
      salesByCategory,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/sales/today-total
router.get("/today-total", protect, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (isDbReady()) {
      const sales = await Sale.find({ date: { $gte: today } });
      const total = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
      return res.json({ total, count: sales.length });
    }

    const sales = (inMemoryStore.sales || []).filter((s) => new Date(s.date || s.saleDate) >= today);
    const total = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
    res.json({ total, count: sales.length });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/sales/trends
router.get("/trends", protect, async (req, res) => {
  try {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    let outletsList = [];
    let salesList = [];

    if (isDbReady()) {
      outletsList = await Outlet.find();
      salesList = await Sale.find();
    } else {
      outletsList = inMemoryStore.outlets || [];
      salesList = inMemoryStore.sales || [];
    }

    const getDayLabel = (d) => {
      const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return dayNames[d.getDay()];
    };

    const trends = days.map((dayLabel) => {
      const row = { period: dayLabel, date: dayLabel };
      outletsList.forEach((out) => {
        const outSalesForDay = salesList.filter((s) => {
          const sOutletId = s.outletId || (typeof s.outlet === "object" ? s.outlet?._id?.toString() : s.outlet?.toString());
          const sDate = s.date || s.saleDate || s.createdAt;
          if (!sDate) return false;
          const d = new Date(sDate);
          return (sOutletId === out._id.toString() || sOutletId === out._id) && getDayLabel(d) === dayLabel;
        });
        row[out.name] = outSalesForDay.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
      });
      return row;
    });

    res.json(trends);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/sales
router.post("/", protect, async (req, res) => {
  const { outletId, outlet, items, totalAmount, paymentMethod, customerPhone } = req.body;

  if (!items || items.length === 0 || !totalAmount) {
    return res.status(400).json({ message: "Cart items and total amount are required" });
  }

  try {
    const saleNum = `TXN-${Math.floor(100000 + Math.random() * 900000)}`;
    const oTarget = outletId || outlet || (inMemoryStore.outlets[0] ? inMemoryStore.outlets[0]._id : "out_1");

    if (isDbReady()) {
      const outletDoc = await Outlet.findById(oTarget);
      const outletName = outletDoc ? outletDoc.name : "Metro Outlet";

      const sale = await Sale.create({
        saleNumber: saleNum,
        outlet: oTarget,
        outletId: oTarget.toString(),
        outletName,
        items,
        totalAmount,
        paymentMethod: paymentMethod || "UPI",
        customerPhone: customerPhone || "",
        saleDate: new Date(),
        date: new Date(),
        managerId: req.user._id ? req.user._id.toString() : "mgr_1",
      });

      // Update product stock levels
      for (const item of items) {
        if (item.productId || item.product) {
          const pId = item.productId || item.product;
          await Product.findByIdAndUpdate(pId, {
            $inc: { stockLevel: -item.quantity },
          });
        }
      }

      return res.status(201).json(sale);
    }

    const outletObj = inMemoryStore.outlets.find((o) => o._id === oTarget);

    const newSale = {
      _id: generateId(),
      saleNumber: saleNum,
      outlet: oTarget,
      outletId: oTarget,
      outletName: outletObj ? outletObj.name : "Metro Outlet",
      items,
      totalAmount,
      paymentMethod: paymentMethod || "UPI",
      customerPhone: customerPhone || "",
      saleDate: new Date(),
      date: new Date(),
      managerId: req.user._id || "mgr_1",
    };

    inMemoryStore.sales.unshift(newSale);

    // Update in-memory stock
    for (const item of items) {
      const prod = inMemoryStore.products.find((p) => p._id === item.productId);
      if (prod) {
        prod.stockLevel = Math.max(0, (prod.stockLevel || 20) - item.quantity);
      }
    }

    res.status(201).json(newSale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
