import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { z } from "zod";
import { User, Throttle } from "./models.js";

export const fail = (status, message) =>
  Object.assign(new Error(message), { status });
const digest = (value) => createHash("sha256").update(value).digest("hex");
const emailMessage = "Enter a valid email address, such as name@example.com.";
const emailSchema = z
  .string({ error: emailMessage })
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ pattern: z.regexes.html5Email, error: emailMessage })
      .max(254, emailMessage),
  );
const passwordSchema = z
  .string({ error: "Enter a password." })
  .min(12, "Use at least 12 characters.")
  .max(128, "Use a password of 128 characters or fewer.");
const linkMessage =
  "This link is incomplete. Open the full link from your email or request a new one.";
const tokenSchema = z
  .string({ error: linkMessage })
  .regex(/^[a-f0-9]{64}$/, linkMessage);
const hash = (password) =>
  argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
const profile = (u) => ({ id: String(u._id), name: u.name, email: u.email });
export async function requireUser(req, res, next) {
  const user =
    req.session.uid &&
    req.session.until > Date.now() &&
    (await User.findOne({
      _id: req.session.uid,
      verified: true,
      generation: req.session.gen,
    }).select("name email"));
  if (!user) throw fail(401, "Please sign in to open your library.");
  req.user = user;
  next();
}
export function authRouter({ origin, send }) {
  const router = Router();
  router.use((req, res, next) => {
    if (req.method === "POST" && req.body == null) req.body = {};
    next();
  });
  const dummy = hash(randomBytes(32).toString("hex"));
  async function issue(user, kind) {
    const token = randomBytes(32).toString("hex");
    const link = {
      digest: digest(token),
      expires: new Date(Date.now() + (kind === "verify" ? 86400000 : 1800000)),
    };
    const field = kind + "Links";
    const account = {
      _id: user._id,
      verified: kind === "reset",
      generation: user.generation,
    };
    const { matchedCount } = await User.updateOne(account, {
      $push: { [field]: { $each: [link], $slice: -5 } },
    });
    if (!matchedCount) return true;

    try {
      await send(
        user.email,
        kind === "verify"
          ? "Verify your MindWeave email"
          : "Reset your MindWeave password",
        origin + "/#/" + kind + "/" + token,
        kind,
      );
      return true;
    } catch (error) {
      const mailStatus = error?.providerStatus ?? error?.responseCode;
      console.error("Account email delivery failed", {
        kind,
        ...(error?.provider === "EmailJS" && { provider: "EmailJS" }),
        ...(Number.isInteger(mailStatus) && { status: mailStatus }),
      });
      // A timeout can occur after the provider accepts the email.
      if (mailStatus >= 400 && mailStatus < 500) {
        await User.updateOne(account, {
          $pull: { [field]: { digest: link.digest } },
        });
      }
      return false;
    }
  }
  function activeLink(kind, token) {
    const value = digest(tokenSchema.parse(token));
    const now = new Date();
    return {
      verified: kind === "reset",
      $or: [
        {
          [kind + "Links"]: {
            $elemMatch: { digest: value, expires: { $gt: now } },
          },
        },
        { [kind + "Digest"]: value, [kind + "Expiry"]: { $gt: now } },
      ],
    };
  }
  router.get("/me", requireUser, (req, res) => res.json(profile(req.user)));
  router.post("/logout", (req, res, next) =>
    req.session.destroy((err) =>
      err
        ? next(err)
        : res.clearCookie("mw.sid", { path: "/" }).sendStatus(204),
    ),
  );
  router.use(async (req, res, next) => {
    const window = Math.floor(Date.now() / 900000);
    const keys = [[req.ip, 100]];
    if (typeof req.body?.email === "string")
      keys.push([req.body.email.trim().toLowerCase(), 25]);
    for (const [key, limit] of keys) {
      const row = await Throttle.findOneAndUpdate(
        { _id: digest(String(key)) + "-" + window },
        {
          $inc: { hits: 1 },
          $setOnInsert: { expires: new Date((window + 2) * 900000) },
        },
        { upsert: true, returnDocument: "after" },
      );
      if (row.hits > limit)
        throw fail(429, "Too many requests. Try again in 15 minutes.");
    }
    next();
  });
  router.post("/register", async (req, res) => {
    const { email, name, password } = z
      .object({
        email: emailSchema,
        name: z
          .string({ error: "Enter your name." })
          .trim()
          .min(1, "Enter your name.")
          .max(80, "Use a name of 80 characters or fewer."),
        password: passwordSchema,
      })
      .parse(req.body);
    let user;
    try {
      user = await User.create({
        email,
        name,
        passwordHash: await hash(password),
      });
    } catch (e) {
      if (e.code !== 11000) throw e;
      const pending = await User.findOne({ email, verified: false });
      const matches = await argon2.verify(
        pending?.passwordHash || (await dummy),
        password,
      );
      if (matches) user = pending;
    }
    if (user && !(await issue(user, "verify"))) {
      return res.status(503).json({
        code: "verification_delivery_failed",
        message:
          "We saved your signup, but couldn't send the verification email. Use Resend verification to try again.",
      });
    }
    res.json({
      message:
        "Check your inbox for a verification link. If it doesn't arrive, use Resend verification.",
    });
  });
  router.post("/verify", async (req, res) => {
    const user = await User.findOneAndUpdate(
      activeLink("verify", req.body.token),
      {
        $set: { verified: true },
        $unset: { verifyLinks: 1, verifyDigest: 1, verifyExpiry: 1 },
      },
    );
    if (!user)
      throw fail(
        400,
        "This verification link has expired or was already used.",
      );
    res.json({ message: "Email verified. You can now sign in." });
  });
  router.post("/login", async (req, res) => {
    const { email, password } = z
      .object({
        email: emailSchema,
        password: z
          .string({ error: "Enter your password." })
          .min(1, "Enter your password.")
          .max(128, "Use a password of 128 characters or fewer."),
      })
      .parse(req.body);
    const user = await User.findOne({ email });
    const valid = await argon2.verify(
      user?.passwordHash || (await dummy),
      password,
    );
    if (!user || !valid)
      throw fail(401, "Check your email address and password.");
    if (!user.verified) throw fail(403, "Verify your email before signing in.");
    await new Promise((resolve, reject) =>
      req.session.regenerate((err) => (err ? reject(err) : resolve())),
    );
    Object.assign(req.session, {
      uid: String(user._id),
      gen: user.generation,
      until: Date.now() + 604800000,
      csrf: randomBytes(32).toString("hex"),
    });
    res.json({ user: profile(user), csrf: req.session.csrf });
  });
  for (const [route, kind, verified] of [
    ["resend-verification", "verify", false],
    ["forgot-password", "reset", true],
  ]) {
    router.post("/" + route, async (req, res) => {
      const user = await User.findOne({
        email: emailSchema.parse(req.body.email),
        verified,
      });
      if (user) await issue(user, kind);
      res.json({
        message:
          "If your account is eligible, check your inbox for a link. If it doesn't arrive, try again later.",
      });
    });
  }
  router.post("/reset-password", async (req, res) => {
    const { token, password } = z
      .object({ token: tokenSchema, password: passwordSchema })
      .parse(req.body);
    const user = await User.findOneAndUpdate(activeLink("reset", token), {
      $set: { passwordHash: await hash(password) },
      $inc: { generation: 1 },
      $unset: { resetLinks: 1, resetDigest: 1, resetExpiry: 1 },
    });
    if (!user)
      throw fail(400, "This reset link has expired or was already used.");
    res.json({ message: "Password updated. Sign in with your new password." });
  });
  router.use((error, req, res, next) => {
    if (error instanceof z.ZodError)
      return res.status(400).json({ message: error.issues[0].message });
    next(error);
  });
  return router;
}
