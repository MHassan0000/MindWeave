import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import mongoose from "mongoose";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { ZodError } from "zod";
import { authRouter, fail } from "./auth.js";
import { workspaces } from "./workspaces.js";
import { readSheet } from "./study.js";
export function createApp({ origin, secret, secure = false, proxy = 0, send }) {
  const app = express();
  const allowedOrigins = new Set([origin]);
  const localOrigin = new URL(origin);
  if (!secure && ["localhost", "127.0.0.1"].includes(localOrigin.hostname)) {
    localOrigin.hostname =
      localOrigin.hostname === "localhost" ? "127.0.0.1" : "localhost";
    allowedOrigins.add(localOrigin.origin);
  }
  app.disable("x-powered-by");
  app.set("trust proxy", proxy);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'"],
          "upgrade-insecure-requests": secure ? [] : null,
        },
      },
      strictTransportSecurity: secure ? undefined : false,
    }),
  );
  app.get("/api/live", (_, res) => res.json({ alive: true }));
  app.get("/api/ready", async (_, res) => {
    try {
      await mongoose.connection.db.admin().ping();
      res.json({ ready: true });
    } catch {
      res.status(503).json({ ready: false });
    }
  });
  const api = express.Router();
  app.use("/api/v1", api);
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Request-Id", randomUUID());
    next();
  });
  api.get("/sheets/:token", readSheet);
  api.use(
    session({
      name: "mw.sid",
      secret,
      saveUninitialized: false,
      resave: false,
      rolling: true,
      store: MongoStore.create({ client: mongoose.connection.getClient() }),
      cookie: { httpOnly: true, secure, sameSite: "lax", maxAge: 12 * 3600000 },
    }),
  );
  api.get("/auth/csrf", (req, res) => {
    req.session.csrf ||= randomBytes(32).toString("hex");
    res.json({ csrf: req.session.csrf });
  });
  api.use((req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (!allowedOrigins.has(req.get("origin")))
      throw fail(403, "Open MindWeave at its configured site address and try again.");
    if (!req.session.csrf)
      throw fail(403, "Your session could not be restored. Allow cookies for this site and try again.");
    if (req.get("x-csrf-token") !== req.session.csrf)
      throw fail(403, "Refresh the page and try again.");
    next();
  });
  api.use(
    "/auth",
    express.json({ limit: "16kb" }),
    authRouter({ origin, send }),
  );
  api.use("/workspaces", express.json({ limit: "4mb" }), workspaces);
  app.use("/api", (_, res) =>
    res.status(404).json({ message: "Unknown API route." }),
  );
  app.use(express.static(path.resolve("dist"), { index: false }));
  app.get("/{*path}", (_, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err instanceof ZodError ? 400 : Number(err.status) || 500;
    const message =
      err instanceof ZodError
        ? (err.issues[0].path.join(".") + " " + err.issues[0].message).trim()
        : status >= 500
          ? "The request could not be completed. Please try again."
          : err.message;
    if (status >= 500)
      console.error(
        JSON.stringify({
          requestId: res.get("X-Request-Id"),
          error: err.name,
          status,
        }),
      );
    res.status(status).json({ message, requestId: res.get("X-Request-Id") });
  });
  return app;
}
