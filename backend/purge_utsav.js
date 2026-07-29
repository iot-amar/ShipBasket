const mongoose = require("mongoose");
const dns = require("dns");

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (err) {}

const dbURIs = {
  cyfer: "mongodb+srv://cyfer:hakkanoodles@cluster00.gtubtsi.mongodb.net/studentdb?appName=Cluster00",
  amarjeet: "mongodb+srv://gabbar8050:Qwerty8050@gabbar.ciopeqn.mongodb.net/collegedb?retryWrites=true&w=majority&appName=Gabbar",
  nikunj: "mongodb+srv://harsh_singh:harshsingh@cluster0.et4sswu.mongodb.net/cluster0?retryWrites=true&w=majority&appName=Cluster0",
  rupesh: "mongodb+srv://rohuuu7252_db_user:clyninpq@rupesh.kvjoper.mongodb.net/project?appName=rupesh",
};

async function purgeUtsav() {
  console.log("Starting removal of manager utsav@gmail.com across all databases...");
  const targetEmailRegex = /utsav/i;

  for (const [name, uri] of Object.entries(dbURIs)) {
    try {
      console.log(`Connecting to ${name} database...`);
      const conn = await mongoose.createConnection(uri).asPromise();
      console.log(`Connected to ${name}. Searching collections...`);

      const collections = await conn.db.listCollections().toArray();
      for (const colInfo of collections) {
        const colName = colInfo.name;
        const collection = conn.db.collection(colName);

        // Delete any record where email matches utsav or name matches utsav
        const result = await collection.deleteMany({
          $or: [
            { email: { $regex: targetEmailRegex } },
            { name: { $regex: targetEmailRegex } }
          ]
        });

        if (result.deletedCount > 0) {
          console.log(`[${name}] Removed ${result.deletedCount} record(s) matching utsav@gmail.com from collection '${colName}'`);
        }
      }

      await conn.close();
    } catch (err) {
      console.warn(`Error operating on ${name} DB (${uri}): ${err.message}`);
    }
  }

  console.log("Purge complete across all database connections!");
  process.exit(0);
}

purgeUtsav();
