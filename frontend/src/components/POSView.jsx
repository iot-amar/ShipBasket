import { useState, useEffect } from "react";
import { api } from "../api";
import { 
    ShoppingCart, 
    Plus, 
    Minus, 
    Trash2, 
    Search, 
    Printer, 
    CheckCircle, 
    Filter, 
    X, 
    PackageSearch, 
    Tag, 
    Store 
} from "lucide-react";

export default function POSView({ products = [], outlets = [], token, refreshData, addToast, onSaleCreated, userRole = "Manager", initialCartProduct, onClearInitialProduct }) {
    const isCustomer = userRole === "Customer";
    const [selectedOutlet, setSelectedOutlet] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [cart, setCart] = useState([]);
    const [paymentMethod, setPaymentMethod] = useState("UPI");
    const [customerPhone, setCustomerPhone] = useState("");
    const [loading, setLoading] = useState(false);
    const [receiptModal, setReceiptModal] = useState(null);

    useEffect(() => {
        if (initialCartProduct) {
            addToCart(initialCartProduct);
            if (onClearInitialProduct) onClearInitialProduct();
        }
    }, [initialCartProduct]);

    // Extract unique categories from product list
    const categories = Array.from(new Set((products || []).map((p) => p.category))).filter(Boolean);

    // Helper to get stock level for a specific product and outlet
    const getProductStock = (product) => {
        if (!product) return 0;
        if (selectedOutlet && Array.isArray(product.stock) && product.stock.length > 0) {
            const s = product.stock.find((item) => {
                const id = typeof item.outletId === "object" ? item.outletId?._id : item.outletId;
                return id === selectedOutlet;
            });
            if (s && s.quantity !== undefined) return s.quantity;
        }
        return product.stockLevel !== undefined ? product.stockLevel : (product.quantity !== undefined ? product.quantity : 20);
    };

    // Robust multi-criteria active products filter
    const activeProducts = (products || []).filter((p) => {
        if (!p) return false;

        const pOutletId = typeof p.outlet === "object" ? p.outlet?._id : p.outlet;
        const matchesOutlet = !selectedOutlet || 
            selectedOutlet === "" || 
            selectedOutlet === "all" || 
            pOutletId === selectedOutlet || 
            p.outletId === selectedOutlet || 
            !pOutletId ||
            (Array.isArray(p.stock) && p.stock.some((s) => {
                const sId = typeof s.outletId === "object" ? s.outletId?._id : s.outletId;
                return sId === selectedOutlet;
            }));

        const matchesCategory = !selectedCategory || selectedCategory === "" || selectedCategory === "all" || p.category === selectedCategory;

        const pName = (p.name || "").toLowerCase();
        const pSku = (p.sku || "").toLowerCase();
        const sQuery = (searchQuery || "").toLowerCase().trim();
        const matchesSearch = !sQuery || pName.includes(sQuery) || pSku.includes(sQuery);

        return matchesOutlet && matchesCategory && matchesSearch;
    });

    const addToCart = (product) => {
        const stock = getProductStock(product);
        if (stock <= 0) {
            addToast("This product is currently out of stock!", "error");
            return;
        }

        const existingItem = cart.find((item) => item.productId === product._id);
        if (existingItem) {
            if (existingItem.quantity >= stock) {
                addToast(`Cannot add more. Only ${stock} units available in stock.`, "warning");
                return;
            }
            setCart(cart.map((item) => item.productId === product._id ? { ...item, quantity: item.quantity + 1 } : item));
        } else {
            const imgList = (product.images && product.images.length > 0) ? product.images : (product.image ? [product.image] : []);
            const firstImg = imgList[0] || "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&auto=format&fit=crop";

            setCart([...cart, {
                productId: product._id,
                productName: product.name,
                unitPrice: product.price,
                maxStock: stock,
                quantity: 1,
                image: firstImg
            }]);
        }
        addToast(`${product.name} added to cart`, "success");
    };

    const updateQuantity = (productId, delta) => {
        setCart(cart.map((item) => {
            if (item.productId === productId) {
                const newQty = item.quantity + delta;
                if (newQty > item.maxStock) {
                    addToast(`Cannot exceed stock limit of ${item.maxStock} pcs`, "warning");
                    return item;
                }
                return newQty > 0 ? { ...item, quantity: newQty } : null;
            }
            return item;
        }).filter(Boolean));
    };

    const removeFromCart = (productId) => {
        setCart(cart.filter((item) => item.productId !== productId));
    };

    const clearCart = () => {
        setCart([]);
        addToast("Cart cleared", "info");
    };

    const resetFilters = () => {
        setSelectedOutlet("");
        setSelectedCategory("");
        setSearchQuery("");
    };

    const calculateSubtotal = () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const calculateTax = () => Math.round(calculateSubtotal() * 0.18); // 18% GST
    const calculateTotal = () => calculateSubtotal() + calculateTax();

    const handleCheckout = async () => {
        if (cart.length === 0) {
            addToast("Your cart is empty! Add products to checkout.", "warning");
            return;
        }

        const checkoutOutletId = selectedOutlet || (outlets[0] ? outlets[0]._id : "out_1");

        setLoading(true);
        try {
            const saleData = {
                outletId: checkoutOutletId,
                outlet: checkoutOutletId,
                items: cart.map((item) => ({
                    productId: item.productId,
                    productName: item.productName,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    subtotal: item.unitPrice * item.quantity
                })),
                paymentMethod,
                customerPhone: customerPhone || "+91 98000 11223",
                totalAmount: calculateTotal()
            };

            const response = await api.recordSale(saleData, token);
            const outletObj = outlets.find((o) => o._id === checkoutOutletId);
            
            const receipt = {
                saleNumber: response.saleNumber || `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
                date: response.date || response.saleDate || new Date().toISOString(),
                outletName: outletObj?.name || "Shipbasket Retail Branch",
                items: cart,
                totalAmount: calculateTotal(),
                paymentMethod,
                customerPhone: customerPhone || "Walk-in Customer"
            };

            if (onSaleCreated) {
                onSaleCreated(receipt);
            }

            setReceiptModal(receipt);
            setCart([]);
            setCustomerPhone("");
            addToast(isCustomer ? "Order placed successfully! Thank you for shopping." : "Sale completed & invoice generated!", "success");
            if (refreshData) refreshData();
        } catch (err) {
            addToast(err.message || "Failed to process transaction", "error");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <div className="page-header">
                <div>
                    <h2 className="page-title">{isCustomer ? "Express Customer Checkout" : "Point-of-Sale (POS) Terminal"}</h2>
                    <p className="page-subtitle">
                        {isCustomer 
                            ? "Select items from store catalog, add to cart, and place order online" 
                            : "Scan catalog items, manage customer carts, and print digital receipts"}
                    </p>
                </div>
            </div>

            <div className="pos-layout">
                {/* Product Catalog Grid & Filters */}
                <div>
                    {/* Filter Bar */}
                    <div style={{ display: "flex", gap: "12px", marginBottom: "20px", flexWrap: "wrap" }}>
                        {/* Search Input */}
                        <div style={{ position: "relative", flexGrow: 1, minWidth: "220px" }}>
                            <Search size={18} style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--text-secondary)" }} />
                            <input 
                                type="text" 
                                className="form-input"
                                style={{ paddingLeft: "42px", paddingRight: searchQuery ? "38px" : "16px" }}
                                placeholder="Search product by name or SKU..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    style={{
                                        position: "absolute",
                                        right: "12px",
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        background: "none",
                                        border: "none",
                                        color: "var(--text-muted)",
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center"
                                    }}
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        {/* Outlet Selector */}
                        <div style={{ width: "210px" }}>
                            <select 
                                className="form-select"
                                value={selectedOutlet}
                                onChange={(e) => setSelectedOutlet(e.target.value)}
                            >
                                <option value="">All Branch Outlets</option>
                                {outlets.map((o) => (
                                    <option key={o._id} value={o._id}>{o.name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Category Selector */}
                        <div style={{ width: "180px" }}>
                            <select 
                                className="form-select"
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                            >
                                <option value="">All Categories</option>
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>{cat}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Active Filters Bar */}
                    {(selectedOutlet || selectedCategory || searchQuery) && (
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px", flexWrap: "wrap", fontSize: "13px" }}>
                            <span style={{ color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                                <Filter size={14} /> Active Filters:
                            </span>
                            {selectedOutlet && (
                                <span className="badge badge-success" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                    <Store size={12} /> {outlets.find(o => o._id === selectedOutlet)?.name || "Branch"}
                                    <X size={12} style={{ cursor: "pointer" }} onClick={() => setSelectedOutlet("")} />
                                </span>
                            )}
                            {selectedCategory && (
                                <span className="badge badge-warning" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                    <Tag size={12} /> {selectedCategory}
                                    <X size={12} style={{ cursor: "pointer" }} onClick={() => setSelectedCategory("")} />
                                </span>
                            )}
                            {searchQuery && (
                                <span className="badge badge-danger" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                    Search: "{searchQuery}"
                                    <X size={12} style={{ cursor: "pointer" }} onClick={() => setSearchQuery("")} />
                                </span>
                            )}
                            <button 
                                className="btn btn-secondary" 
                                style={{ padding: "2px 10px", fontSize: "12px", height: "auto" }}
                                onClick={resetFilters}
                            >
                                Reset All
                            </button>
                        </div>
                    )}

                    {/* Products Grid */}
                    {activeProducts.length === 0 ? (
                        <div className="card-panel flex-center" style={{ minHeight: "320px", flexDirection: "column", gap: "12px", textAlign: "center", padding: "40px 20px" }}>
                            <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "var(--color-primary-light)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-primary)" }}>
                                <PackageSearch size={32} />
                            </div>
                            <div>
                                <h3 style={{ fontSize: "18px", marginBottom: "4px" }}>No Products Found</h3>
                                <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: 0 }}>
                                    There are no items matching your filter settings or search query.
                                </p>
                            </div>
                            <button className="btn btn-secondary" onClick={resetFilters} style={{ marginTop: "8px" }}>
                                Clear Filters & Show All
                            </button>
                        </div>
                    ) : (
                        <div className="pos-products-grid">
                            {activeProducts.map((p) => {
                                const stock = getProductStock(p);
                                const isOut = stock <= 0;
                                const isLow = stock > 0 && stock <= (p.lowStockAlertThreshold || 10);
                                const imgList = (p.images && p.images.length > 0) ? p.images : (p.image ? [p.image] : []);
                                const mainImg = imgList[0] || "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&auto=format&fit=crop";

                                return (
                                    <div 
                                        key={p._id} 
                                        className={`pos-product-card ${isOut ? "out-of-stock" : ""}`} 
                                        onClick={() => !isOut && addToCart(p)}
                                    >
                                        <div className="pos-product-img-wrapper">
                                            <img 
                                                src={mainImg} 
                                                alt={p.name} 
                                                className="pos-product-img"
                                                onError={(e) => { e.target.src = "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&auto=format&fit=crop"; }}
                                            />
                                            <div style={{ position: "absolute", top: "8px", left: "8px" }}>
                                                <span className="badge badge-success" style={{ backdropFilter: "blur(6px)", background: "rgba(46, 196, 182, 0.9)", color: "#000", fontWeight: "700" }}>
                                                    {p.category}
                                                </span>
                                            </div>
                                            <div style={{ position: "absolute", top: "8px", right: "8px" }}>
                                                <span className={`badge ${isOut ? "badge-danger" : isLow ? "badge-warning" : "badge-success"}`} style={{ backdropFilter: "blur(6px)" }}>
                                                    {isOut ? "OUT OF STOCK" : `${stock} pcs`}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="pos-product-card-body">
                                            <h4 style={{ fontSize: "15px", fontWeight: "600", color: "var(--text-primary)", marginBottom: "4px", lineHeight: "1.3" }}>
                                                {p.name}
                                            </h4>
                                            <span style={{ fontSize: "11px", color: "var(--text-muted)", display: "block", marginBottom: "12px" }}>
                                                SKU: <code className="pm-sku-code">{p.sku}</code>
                                            </span>

                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto", paddingTop: "8px" }}>
                                                <div style={{ fontSize: "18px", fontWeight: "700", color: "var(--color-primary)" }}>
                                                    ₹{p.price}
                                                </div>
                                                <button 
                                                    type="button"
                                                    className={`btn ${isOut ? "btn-secondary" : "btn-primary"}`}
                                                    style={{ padding: "6px 12px", fontSize: "12px" }}
                                                    disabled={isOut}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (!isOut) addToCart(p);
                                                    }}
                                                >
                                                    <Plus size={14} /> Add
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Cart & Checkout Panel */}
                <div className="card-panel pos-cart-panel">
                    <div className="pos-cart-header">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <ShoppingCart className="text-primary" size={20} />
                            <h3 style={{ margin: 0, fontSize: "16px" }}>Checkout Cart</h3>
                            {cart.length > 0 && (
                                <span className="badge badge-success" style={{ borderRadius: "50%", padding: "2px 8px" }}>
                                    {cart.reduce((sum, i) => sum + i.quantity, 0)}
                                </span>
                            )}
                        </div>
                        {cart.length > 0 && (
                            <button 
                                type="button" 
                                onClick={clearCart} 
                                style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}
                                title="Clear all items in cart"
                            >
                                <Trash2 size={14} /> Clear
                            </button>
                        )}
                    </div>

                    <div className="pos-cart-items">
                        {cart.length === 0 ? (
                            <div className="flex-center" style={{ height: "200px", color: "var(--text-secondary)", flexDirection: "column", textAlign: "center", gap: "6px" }}>
                                <ShoppingCart size={36} style={{ opacity: 0.3 }} />
                                <span style={{ fontWeight: "600", fontSize: "14px" }}>Cart is currently empty</span>
                                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Click items on the left to add to order</span>
                            </div>
                        ) : (
                            cart.map((item) => (
                                <div key={item.productId} className="pos-cart-item">
                                    <div style={{ width: "36px", height: "36px", borderRadius: "8px", overflow: "hidden", background: "rgba(0,0,0,0.3)", flexShrink: 0 }}>
                                        <img src={item.image} alt={item.productName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                    </div>

                                    <div style={{ flexGrow: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: "600", fontSize: "13px", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                            {item.productName}
                                        </div>
                                        <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                                            ₹{item.unitPrice} × {item.quantity} = <strong style={{ color: "var(--text-primary)" }}>₹{item.unitPrice * item.quantity}</strong>
                                        </div>
                                    </div>

                                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                                        <button className="pos-cart-qty-btn" onClick={() => updateQuantity(item.productId, -1)}>-</button>
                                        <span style={{ fontSize: "13px", fontWeight: "700", minWidth: "18px", textAlign: "center" }}>{item.quantity}</span>
                                        <button className="pos-cart-qty-btn" onClick={() => updateQuantity(item.productId, 1)}>+</button>
                                        <button 
                                            onClick={() => removeFromCart(item.productId)}
                                            style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", marginLeft: "4px" }}
                                            title="Remove item"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="pos-cart-summary">
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                            <span style={{ color: "var(--text-secondary)" }}>Subtotal</span>
                            <span style={{ fontWeight: "600" }}>₹{calculateSubtotal()}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                            <span style={{ color: "var(--text-secondary)" }}>GST Tax (18%)</span>
                            <span style={{ fontWeight: "600" }}>₹{calculateTax()}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "16px", fontWeight: "700", color: "var(--color-primary)", marginTop: "4px", paddingTop: "8px", borderTop: "1px dashed var(--border-color)" }}>
                            <span>Total Payable</span>
                            <span>₹{calculateTotal()}</span>
                        </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: "12px" }}>
                        <label className="form-label" style={{ fontSize: "12px" }}>Payment Method</label>
                        <select className="form-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                            <option value="UPI">UPI / QR Code</option>
                            <option value="Card">Credit / Debit Card</option>
                            <option value="Cash">Cash</option>
                            <option value="Net Banking">Net Banking</option>
                        </select>
                    </div>

                    <div className="form-group" style={{ marginBottom: "16px" }}>
                        <label className="form-label" style={{ fontSize: "12px" }}>Customer Mobile (Optional)</label>
                        <input 
                            type="text" 
                            className="form-input" 
                            placeholder="+91 98765 43210"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                        />
                    </div>

                    <button 
                        className="btn btn-primary" 
                        style={{ width: "100%", padding: "14px" }}
                        disabled={cart.length === 0 || loading}
                        onClick={handleCheckout}
                    >
                        {loading ? "Processing Sale..." : `Complete Checkout (₹${calculateTotal()})`}
                    </button>
                </div>
            </div>

            {/* Receipt Printable Modal */}
            {receiptModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: "450px" }}>
                        <div className="modal-header">
                            <h3 style={{ display: "flex", alignItems: "center", gap: "8px", margin: 0, fontSize: "16px" }}>
                                <CheckCircle color="var(--color-success)" size={20} />
                                Digital Receipt Generated
                            </h3>
                        </div>
                        <div className="modal-body" style={{ background: "#ffffff", color: "#000000", borderRadius: "12px", padding: "20px" }}>
                            <div style={{ textAlign: "center", marginBottom: "16px", borderBottom: "1px dashed #ccc", paddingBottom: "12px" }}>
                                <h2 style={{ fontSize: "18px", margin: 0, color: "#000" }}>Shipbasket Retail Portal</h2>
                                <p style={{ fontSize: "12px", color: "#555", margin: "4px 0 0" }}>{receiptModal.outletName || "Shipbasket Branch"}</p>
                                <p style={{ fontSize: "11px", color: "#777", margin: "2px 0 0" }}>Receipt #: {receiptModal.saleNumber || "TXN-88219"}</p>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
                                {receiptModal.items?.map((item, idx) => (
                                    <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                                        <span>{item.productName} (x{item.quantity})</span>
                                        <span>₹{item.unitPrice * item.quantity}</span>
                                    </div>
                                ))}
                            </div>
                            <div style={{ borderTop: "1px solid #000", paddingTop: "8px", display: "flex", justifyContent: "space-between", fontWeight: "700" }}>
                                <span>Grand Total</span>
                                <span>₹{receiptModal.totalAmount}</span>
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => window.print()}>
                                <Printer size={16} /> Print Receipt
                            </button>
                            <button className="btn btn-primary" onClick={() => setReceiptModal(null)}>Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
