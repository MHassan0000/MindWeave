import { mkdir } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { createServer } from "vite";
import { start } from "../server/start.js";
import { missingMailEnvironment } from "../server/mail.js";
try {
  process.loadEnvFile(".env.local");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
if (process.env.NODE_ENV === "production")
  throw new Error("Use npm start for production.");
const env = { ...process.env };
let mongo;
let send;
const localDb = process.argv.includes("--local-db");
const localMail = process.argv.includes("--local-mail");
const missingMail = localMail ? [] : missingMailEnvironment(env);
if (localDb || !env.MONGODB_URI || env.MONGODB_URI.includes("REPLACE_")) {
  const dbPath = path.resolve(".local/mongo");
  await mkdir(dbPath, { recursive: true });
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: path.resolve(".local/bin") },
    instance: {
      dbPath,
      storageEngine: "wiredTiger",
      ip: "127.0.0.1",
      launchTimeout: 90000,
    },
  });
  env.MONGODB_URI = mongo.getUri("mindweave");
  console.log("Using the local development database under .local/mongo.");
}
if (localMail || missingMail.length) {
  console.log(
    localMail
      ? "Verification and password reset links will appear in this terminal."
      : "Local email links are enabled until you configure " +
          missingMail.join(", ") +
          ".",
  );
  send = async (to, subject, link) =>
    console.log("[Local mail] " + to + " | " + subject + "\n" + link);
}
if (!env.SESSION_SECRET || env.SESSION_SECRET.includes("REPLACE_"))
  env.SESSION_SECRET = randomBytes(48).toString("hex");
env.APP_ORIGIN ||= "http://localhost:5173";
let close, web;
async function stop() {
  await web?.close();
  await close?.();
  await mongo?.stop({ doCleanup: false });
}
try {
  close = await start(env, send);
  web = await createServer();
  await web.listen();
  web.printUrls();
} catch (e) {
  await stop();
  throw e;
}
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, async () => {
    await stop();
    process.exit(0);
  });
