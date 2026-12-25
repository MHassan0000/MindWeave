import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { createApp } from "../server/app.js";
import { createMailer } from "../server/mail.js";
import vercelHandler from "../api/entry.js";
import { User, Workspace, Throttle } from "../server/models.js";
import { mapSchema } from "../shared/map.js";
import { readFile } from "node:fs/promises";
import { studyChecks, measureLibrary } from "./study-checks.js";
const sample = JSON.parse(
  await readFile(new URL("../web/src/sample.json", import.meta.url)),
);
const emailjs = {
  MAIL_PROVIDER: "emailjs",
  EMAILJS_SERVICE_ID: "service_test",
  EMAILJS_PUBLIC_KEY: "test-public-key",
  EMAILJS_PRIVATE_KEY: "test-private-key",
  EMAILJS_VERIFY_TEMPLATE_ID: "template_account",
  EMAILJS_RESET_TEMPLATE_ID: "template_account",
};
test("EmailJS requires a private key and reports provider failures without exposing the response", async () => {
  assert.throws(
    () => createMailer({ ...emailjs, EMAILJS_PRIVATE_KEY: "REPLACE_WITH_KEY" }),
    /EMAILJS_PRIVATE_KEY/,
  );
  const send = createMailer(
    emailjs,
    async () => new Response("provider-specific details", { status: 429 }),
  );
  await assert.rejects(
    () =>
      send("student@example.test", "Verify", "https://example.test", "verify"),
    { message: "EmailJS returned HTTP 429." },
  );
});
test("starter map and portable data integrity", () => {
  assert.equal(mapSchema.parse(sample).notes.length, 7);
  assert.equal(sample.connections.length, 9);
  for (const edge of [
    { source: "dom", target: "dom" },
    { source: "absent", target: "dom" },
    { source: "dom", target: "fundamentals" },
  ]) {
    assert.equal(
      mapSchema.safeParse({
        ...sample,
        connections: [...sample.connections, edge],
      }).success,
      false,
    );
  }
});
test(
  "private workspace across sessions, conflict handling, token lifecycle and logout",
  { timeout: 240000 },
  async (t) => {
    const db = await MongoMemoryServer.create({
      binary: { downloadDir: path.resolve(".local/bin") },
      instance: { launchTimeout: 90000 },
    });
    t.after(async () => {
      await mongoose.disconnect();
      await db.stop();
    });
    await mongoose.connect(db.getUri("test"));
    await Promise.all([User.init(), Workspace.init(), Throttle.init()]);
    Object.assign(process.env, {
      MONGODB_URI: db.getUri("test"),
      APP_ORIGIN: "https://workspace.example.test",
      SESSION_SECRET: "isolated-function-test-secret-at-least-thirty-two-bytes",
      MAIL_PROVIDER: "smtp",
      SMTP_HOST: "localhost",
      SMTP_PORT: "587",
      SMTP_SECURE: "false",
      SMTP_USER: "tester",
      SMTP_PASS: "isolated-test",
      MAIL_FROM: "test@example.test",
    });
    delete process.env.TRUST_PROXY_HOPS;
    const warm = await Promise.all(
      ["ready", "v1/auth/csrf"].map((route) =>
        request(vercelHandler)
          .get("/api/entry")
          .query({ mwRoute: route })
          .set("X-Forwarded-Proto", "https")
          .expect(200),
      ),
    );
    assert.equal(warm[0].body.ready, true);
    assert.match(warm[1].headers["set-cookie"][0], /Secure/);
    await request(vercelHandler)
      .post("/api/entry?mwRoute=v1/auth/login")
      .set("Origin", process.env.APP_ORIGIN)
      .set("X-Forwarded-Proto", "https")
      .set("Cookie", warm[1].headers["set-cookie"][0].split(";")[0])
      .set("X-CSRF-Token", warm[1].body.csrf)
      .send({})
      .expect(400);
    const mail = new Map();
    let rejectMail = false;
    const origin = "http://localhost:5173";
    const app = createApp({
      origin,
      secret: "test-only-secret-with-more-than-thirty-two-bytes",
      send: createMailer(emailjs, async (url, options) => {
        assert.equal(url, "https://api.emailjs.com/api/v1.0/email/send");
        assert.equal(options.method, "POST");
        const payload = JSON.parse(options.body);
        assert.equal(payload.service_id, emailjs.EMAILJS_SERVICE_ID);
        assert.equal(payload.user_id, emailjs.EMAILJS_PUBLIC_KEY);
        assert.equal(payload.accessToken, emailjs.EMAILJS_PRIVATE_KEY);
        const { email, link, subject, message, action } =
          payload.template_params;
        assert.equal(new URL(link).origin, origin);
        if (rejectMail)
          return new Response("provider unavailable", { status: 403 });
        mail.set(email, {
          link,
          subject,
          message,
          action,
          template: payload.template_id,
        });
        return new Response("OK");
      }),
    });
    function client() {
      const browser = request.agent(app);
      let csrf;
      return {
        get: (p) => browser.get("/api/v1" + p),
        async write(method, route, body) {
          if (!csrf)
            csrf = (await browser.get("/api/v1/auth/csrf").expect(200)).body
              .csrf;
          const res = await browser[method]("/api/v1" + route)
            .set("Origin", origin)
            .set("X-CSRF-Token", csrf)
            .send(body);
          if (res.body.csrf) csrf = res.body.csrf;
          return res;
        },
      };
    }
    const a = client(),
      b = client(),
      second = client();
    const pass = "a long test password";
    const address = "student@example.test";
    const signup = { email: address, name: "Student", password: pass };
    for (const route of [
      "register",
      "login",
      "forgot-password",
      "resend-verification",
    ]) {
      const invalid = await a.write("post", "/auth/" + route, {
        ...signup,
        email: "invalid",
      });
      assert.equal(invalid.status, 400);
      assert.equal(
        invalid.body.message,
        "Enter a valid email address, such as name@example.com.",
      );
    }
    rejectMail = true;
    const failed = await a.write("post", "/auth/register", signup);
    assert.equal(failed.status, 503);
    assert.equal(failed.body.code, "verification_delivery_failed");
    const pending = await User.findOne({ email: address });
    assert.equal(pending.verified, false);
    assert.equal(pending.verifyLinks.length, 0);
    rejectMail = false;
    await a.write("post", "/auth/register", {
      ...signup,
      password: "a different test password",
    });
    assert.equal(mail.has(address), false);
    for (const [c, email] of [
      [a, address],
      [b, "other@example.test"],
    ]) {
      assert.equal(
        (
          await c.write("post", "/auth/register", {
            email,
            password: pass,
            name: "Student",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await c.write("post", "/auth/login", {
            email: " " + email.toUpperCase() + " ",
            password: pass,
          })
        ).status,
        403,
      );
      const verification = mail.get(email);
      if (email === address) {
        assert.equal(
          String((await User.findOne({ email }))._id),
          String(pending._id),
        );
        rejectMail = true;
        const unsuccessful = await c.write(
          "post",
          "/auth/resend-verification",
          { email },
        );
        const unknown = await c.write("post", "/auth/resend-verification", {
          email: "unknown@example.test",
        });
        assert.equal(unsuccessful.status, 200);
        assert.deepEqual(unsuccessful.body, unknown.body);
        rejectMail = false;
        assert.equal(
          (await c.write("post", "/auth/resend-verification", { email }))
            .status,
          200,
        );
        assert.notEqual(mail.get(email).link, verification.link);
      }
      assert.equal(verification.template, emailjs.EMAILJS_VERIFY_TEMPLATE_ID);
      assert.equal(verification.subject, "Verify your MindWeave email");
      assert.equal(verification.action, "Verify email");
      assert.match(verification.message, /24 hours/);
      assert.match(verification.link, /#\/verify\/[a-f0-9]{64}$/);
      const token = verification.link.split("/").pop();
      assert.equal(
        (await c.write("post", "/auth/verify", { token })).status,
        200,
      );
      assert.equal(
        (await c.write("post", "/auth/verify", { token })).status,
        400,
      );
      if (email === address) {
        assert.equal(
          (
            await c.write("post", "/auth/verify", {
              token: mail.get(email).link.split("/").pop(),
            })
          ).status,
          400,
        );
      }
      assert.equal(
        (await c.write("post", "/auth/login", { email, password: pass }))
          .status,
        200,
      );
    }
    await request(app)
      .post("/api/v1/workspaces")
      .send({ name: "unauthorized" })
      .expect(403);
    assert.equal(
      (await a.write("post", "/workspaces", { name: "Math" })).status,
      201,
    );
    const imported = await a.write("post", "/workspaces/import", sample);
    assert.equal(imported.status, 200, JSON.stringify(imported.body));
    const map = imported.body,
      route = "/workspaces/" + map.id;
    assert.equal(
      (await a.write("post", "/workspaces/import", sample)).body.id,
      map.id,
    );
    await b.get(route).expect(404);
    assert.equal((await b.write("put", route, map)).status, 404);
    assert.equal((await b.write("delete", route, { revision: 0 })).status, 404);
    const replies = await Promise.all(
      ["First edit", "Second edit"].map((name) =>
        a.write("put", route, { ...map, name }),
      ),
    );
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
    const email = "student@example.test";
    assert.equal(
      (await second.write("post", "/auth/login", { email, password: pass }))
        .status,
      200,
    );
    const shared = (await second.get(route).expect(200)).body;
    assert.equal(shared.revision, 1);
    assert.equal(shared.notes.length, 7);
    const backup = mapSchema.parse(shared);
    const recovered = await b.write("post", "/workspaces/import", backup);
    assert.equal(recovered.status, 200);
    assert.notEqual(recovered.body.id, shared.id);
    assert.deepEqual(mapSchema.parse(recovered.body), backup);
    assert.equal(
      (
        await b.write("delete", "/workspaces/" + recovered.body.id, {
          revision: recovered.body.revision,
        })
      ).status,
      204,
    );
    await studyChecks({
      owner: a,
      other: b,
      device: second,
      guest: client(),
      sample,
    });
    await measureLibrary(a, pending._id);
    assert.equal(
      (await a.write("post", "/auth/forgot-password", { email })).status,
      200,
    );
    const reset = mail.get(email);
    assert.equal(reset.template, emailjs.EMAILJS_RESET_TEMPLATE_ID);
    assert.equal(reset.subject, "Reset your MindWeave password");
    assert.equal(reset.action, "Reset password");
    assert.match(reset.message, /30 minutes/);
    assert.match(reset.link, /#\/reset\/[a-f0-9]{64}$/);
    rejectMail = true;
    assert.equal(
      (await a.write("post", "/auth/forgot-password", { email })).status,
      200,
    );
    rejectMail = false;
    const replacement = {
      token: reset.link.split("/").pop(),
      password: "replacement test password",
    };
    assert.equal(
      (await a.write("post", "/auth/reset-password", replacement)).status,
      200,
    );
    assert.equal(
      (await a.write("post", "/auth/reset-password", replacement)).status,
      400,
    );
    await second.get(route).expect(401);
    await a.get(route).expect(401);
    assert.equal(
      (
        await a.write("post", "/auth/login", {
          email,
          password: replacement.password,
        })
      ).status,
      200,
    );
    assert.equal((await a.write("delete", route, { revision: 1 })).status, 204);
    await a.get(route).expect(404);
    assert.equal((await a.write("post", "/auth/logout", {})).status, 204);
    await a.get("/auth/me").expect(401);
  },
);
