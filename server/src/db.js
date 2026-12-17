import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { config } from "./config.js";

let memoryServer;

export async function connectDB() {
  let uri = config.mongoUri;

  // no MONGO_URI -> spin up a local mongod that keeps its data on disk
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    const dbPath = path.resolve(".mongo-data");
    fs.mkdirSync(dbPath, { recursive: true });

    memoryServer = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: "wiredTiger", port: 27018 },
    });
    uri = memoryServer.getUri("taskmanager");
    console.log("Using local mongodb at", dbPath);
  }

  await mongoose.connect(uri);
  console.log("MongoDB connected");
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop({ doCleanup: false });
}
