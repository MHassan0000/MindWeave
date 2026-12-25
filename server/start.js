import mongoose from "mongoose";
import { createApp } from "./app.js";
import { createMailer } from "./mail.js";
import { User, Workspace, Throttle, Publication, Review } from "./models.js";
export class StartupError extends Error {}

export async function initialize(env, localSend) {
  const secure = env.NODE_ENV === "production";
  for (const key of ["MONGODB_URI", "SESSION_SECRET", "APP_ORIGIN"]) {
    if (!env[key] || env[key].includes("REPLACE_"))
      throw new StartupError(
        "Set " + key + " in the environment before starting the service.",
      );
  }
  const origin = URL.parse(env.APP_ORIGIN);
  if (
    !origin ||
    origin.origin !== env.APP_ORIGIN.replace(/\/$/, "") ||
    (secure && origin.protocol !== "https:")
  )
    throw new StartupError("Set APP_ORIGIN to the public origin (HTTPS in production).");
  if (env.SESSION_SECRET.length < 32)
    throw new StartupError("SESSION_SECRET must contain at least 32 characters.");
  const proxy = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(proxy) || proxy < 0)
    throw new StartupError("Invalid TRUST_PROXY_HOPS.");
  const send = localSend || createMailer(env);
  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 8,
    maxIdleTimeMS: 60000,
  }).catch((error) => {
    throw new StartupError("MongoDB connection failed (" + error.name + (Number.isInteger(error.code) ? ", code " + error.code : "") + ").");
  });
  await Promise.all(
    [User, Workspace, Throttle, Publication, Review].map((model) =>
      model.init(),
    ),
  ).catch((error) => {
    throw new StartupError("MongoDB collection or index initialization failed (" + error.name + (Number.isInteger(error.code) ? ", code " + error.code : "") + ").");
  });
  return createApp({
    origin: origin.origin,
    secret: env.SESSION_SECRET,
    secure,
    proxy,
    send,
  });
}
export async function start(env, localSend) {
  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid PORT.");
  const app = await initialize(env, localSend);
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(port, localSend ? "127.0.0.1" : "0.0.0.0", () =>
      resolve(s),
    );
    s.on("error", reject);
  });
  console.log("MindWeave API listening on port " + port);
  return async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  };
}
import { pathToFileURL } from "node:url";
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const close = await start(process.env);
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, async () => {
      await close();
      process.exit(0);
    });
}
