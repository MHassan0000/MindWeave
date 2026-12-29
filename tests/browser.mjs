import { chromium } from "playwright";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import path from "node:path";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import { User, Workspace, Throttle } from "../server/models.js";
import { createServer } from "node:http";
import {
  historyJourney,
  studyJourney,
  resumeReview,
  measureCanvas,
} from "./editor-journeys.mjs";
const db = await MongoMemoryServer.create({
  binary: { downloadDir: path.resolve(".local/bin") },
  instance: { launchTimeout: 90000 },
});
let browser, server;
try {
  await mongoose.connect(db.getUri("browserTest"));
  await Promise.all([User.init(), Workspace.init(), Throttle.init()]);
  server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  let link;
  let rejectSignupEmail = true;
  server.on(
    "request",
    createApp({
      origin,
      secret: "browser-test-only-long-secret-is-isolated",
      send: async (_, __, url) => {
        if (rejectSignupEmail) {
          rejectSignupEmail = false;
          throw Object.assign(new Error("test email rejected"), {
            providerStatus: 403,
          });
        }
        link = url;
      },
    }),
  );
  browser = await chromium.launch({
    channel: process.platform === "win32" ? "chrome" : undefined,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage(),
    errors = [];
  const initialPassword = "semester browser password";
  const replacementPassword = "replacement browser password";
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(origin);
  await page.getByRole("heading", { name: "Think in connections." }).waitFor();
  const root = page.locator("html");
  assert.equal(await root.getAttribute("data-theme"), "dark");
  const background = (selector) =>
    page
      .locator(selector)
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(await background(".home"), "rgb(11, 11, 12)");
  assert.equal(await background(".demoWindow"), "rgb(21, 21, 23)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator(".atlasPreview")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(
    await page
      .locator(".atlasPreview")
      .evaluate((el) => getComputedStyle(el).animationName),
    "preview-settle",
  );
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.getByRole("button", { name: "Switch to dark mode" }).waitFor();
  await page.locator(".atlasPreview .miniNode[aria-pressed=true]").waitFor();
  assert.equal(
    await page
      .locator(".homeNav .brand img")
      .evaluate((image) => image.complete && image.naturalWidth > 0),
    true,
  );
  assert.equal(await root.getAttribute("data-theme"), "light");
  assert.equal(
    await page
      .locator(".home")
      .evaluate((home) => getComputedStyle(home).backgroundColor),
    "rgb(243, 246, 239)",
  );
  assert.equal(await background(".demoWindow"), "rgb(224, 237, 200)");
  await page.reload();
  await page.getByRole("button", { name: "Switch to dark mode" }).waitFor();
  assert.equal(await root.getAttribute("data-theme"), "light");
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: "Explore a map" }).click();
  await page
    .locator(".miniNode")
    .filter({ hasText: "DOM Manipulation" })
    .click();
  await page
    .locator(".demoNote h3")
    .filter({ hasText: "DOM Manipulation" })
    .waitFor();
  await page.getByRole("button", { name: "Music theory", exact: true }).click();
  await page.locator(".miniNode").filter({ hasText: "Syncopation" }).click();
  await page.getByRole("heading", { name: "Syncopation" }).waitFor();
  await page.getByRole("button", { name: "#async", exact: true }).click();
  assert.ok((await page.locator(".finderResult").count()) > 0);
  await page
    .getByLabel("Search the sample notebook")
    .fill("no matching concept zz");
  await page.locator(".finderEmpty").waitFor();
  await page.getByRole("button", { name: "Clear notebook search" }).click();
  assert.equal(await page.locator(".finderResult").count(), 7);
  const sampleEditor = page.getByRole("region", {
    name: /three ways to write/,
  });
  await sampleEditor.getByLabel("Problem").fill("What is my course grade?");
  await sampleEditor
    .getByRole("button", { name: "Lecture", exact: true })
    .click();
  await sampleEditor.getByLabel("Key idea").waitFor();
  await sampleEditor.getByRole("button", { name: "Worked example" }).click();
  assert.equal(
    await sampleEditor.getByLabel("Problem").inputValue(),
    "What is my course grade?",
  );
  for (const action of ["Try again later", "Remembered", "Remembered"]) {
    await page.getByRole("button", { name: "Reveal answer" }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
  }
  await page.getByText("Both connections recalled.").waitFor();
  await page.getByRole("button", { name: "Repeat practice" }).click();
  await page.getByText("Can I take my notes with me?", { exact: true }).click();
  await page.locator(".guideQuestions details[open] p").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "New note", exact: true }).count(),
    0,
  );
  await page
    .locator(".homeNav")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .press("Enter");
  assert.equal(
    await page.getByLabel("Password", { exact: true }).getAttribute("type"),
    "text",
  );
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Your name").fill("Course Tester");
  await page.getByLabel("Email address").fill("browser@example.test");
  const password = page.getByLabel("Password", { exact: true });
  assert.equal(await password.getAttribute("type"), "password");
  await password.fill(initialPassword);
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  assert.equal(await password.getAttribute("type"), "text");
  assert.equal(await password.inputValue(), initialPassword);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const resend = page.getByRole("dialog", { name: "Resend verification" });
  await resend
    .getByRole("alert")
    .filter({ hasText: "We saved your signup" })
    .waitFor();
  assert.equal(
    await resend.getByLabel("Email address").inputValue(),
    "browser@example.test",
  );
  await resend.getByRole("button", { name: "Send email", exact: true }).click();
  await page.getByText(/If your account is eligible/).waitFor();
  await page.goto(link);
  await page.reload();
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await page.getByText(/Email verified/).waitFor();
  await page.getByLabel("Email address").fill("browser@example.test");
  await password.fill(initialPassword);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await page.getByRole("button", { name: "Use starter map" }).click();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await page.getByText("Saved to your library").waitFor();
  const workspaceUrl = page.url();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.getByRole("button", { name: "Expand sidebar" }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Find a note" }).waitFor();
  assert.equal(
    await page.getByRole("navigation", { name: "Workspace notes" }).count(),
    0,
  );
  await page.keyboard.press("/");
  const noteSearch = page.getByRole("textbox", { name: "Search notes" });
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "Search notes",
  );
  await noteSearch.fill("DOM Manipulation");
  assert.equal(
    await page
      .getByRole("navigation", { name: "Workspace notes" })
      .getByRole("button")
      .count(),
    1,
  );
  await noteSearch.fill("");
  await noteSearch.blur();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll(".react-flow__edge").length === 9,
  );
  const domNote = page.locator('.react-flow__node[data-id="dom"]');
  const notePosition = () =>
    domNote.evaluate((element) => {
      const { m41, m42 } = new DOMMatrixReadOnly(
        getComputedStyle(element).transform,
      );
      return { x: m41, y: m42 };
    });
  const viewport = page.locator(".react-flow__viewport");
  const camera = () =>
    viewport.evaluate((element) => getComputedStyle(element).transform);
  const zoom = await viewport.evaluate(
    (element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m11,
  );
  const card = await domNote.locator(".graphCard").boundingBox();
  const initialPosition = await notePosition();
  let releaseSave;
  const saveGate = new Promise((resolve) => {
    releaseSave = resolve;
  });
  async function holdSave(route) {
    if (route.request().method() === "PATCH") await saveGate;
    await route.continue();
  }
  await page.route("**/api/v1/workspaces/**", holdSave);
  const moved = page.waitForResponse(
    (r) =>
      r.request().method() === "PATCH" &&
      r.url().includes("/api/v1/workspaces/"),
  );
  await page.mouse.move(card.x + 30, card.y + 30);
  await page.mouse.down();
  await page.mouse.move(card.x + 30 - 135 * zoom, card.y + 55, { steps: 8 });
  const dragging = await notePosition();
  await page.mouse.up();
  await page.getByRole("status").filter({ hasText: "Saving" }).waitFor();
  const pending = await notePosition();
  releaseSave();
  const ack = await moved;
  assert.equal(ack.status(), 200);
  const movedMap = await (await page.request.get(ack.url())).json();
  await page.unroute("**/api/v1/workspaces/**", holdSave);
  assert.deepEqual(pending, dragging);
  let savedPosition = movedMap.notes.find((n) => n.id === "dom");
  assert.ok(savedPosition.x < 0);
  await page
    .getByRole("status")
    .filter({ hasText: "Saved to your library" })
    .waitFor();
  assert.ok(Math.abs((await notePosition()).x - savedPosition.x) < 0.01);
  await historyJourney(page, workspaceUrl, initialPosition, savedPosition);
  await domNote.locator(".graphCard").click();
  const beforeFocus = await camera();
  await page.getByRole("button", { name: "Focus on this note" }).click();
  const ids = new Set([
    "dom",
    ...movedMap.connections
      .filter((e) => e.source === "dom" || e.target === "dom")
      .map((e) => (e.source === "dom" ? e.target : e.source)),
  ]);
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll(".react-flow__node").length === expected,
    ids.size,
  );
  assert.deepEqual(
    new Set(
      await page
        .locator(".react-flow__node")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.id)),
    ),
    ids,
  );
  await page.getByRole("button", { name: "Show full map" }).click();
  await page.waitForFunction(
    (total) => document.querySelectorAll(".react-flow__node").length === total,
    movedMap.notes.length,
  );
  assert.equal(await camera(), beforeFocus);
  const grip = page.getByRole("separator", { name: "Resize note details" });
  const gripBox = await grip.boundingBox();
  const panelWidth = () => page.locator(".inspector").evaluate((el) => el.clientWidth);
  const originalWidth = await panelWidth();
  const gripX = gripBox.x + gripBox.width / 2;
  const gripY = gripBox.y + gripBox.height / 2;
  await page.mouse.move(gripX, gripY);
  await page.mouse.down();
  await page.mouse.move(gripX - 80, gripY, { steps: 5 });
  await page.mouse.up();
  assert.equal(await panelWidth(), originalWidth + 80);
  await grip.press("ArrowRight");
  assert.equal(await panelWidth(), originalWidth + 64);
  // Exercise the short laptop layout with the topic strip and the widest panel.
  await page.setViewportSize({ width: 1228, height: 564 });
  await page.getByRole("button", { name: "Fit map", exact: true }).click();
  await page.locator('.react-flow__node[data-id="events"] .graphCard').click();
  await page.getByRole("button", { name: "Focus on this note" }).click();
  await grip.press("End");
  for (const width of [1228, 960, 768]) {
    await page.setViewportSize({ width, height: 564 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".surface").getBoundingClientRect();
      const card = document.querySelector('.react-flow__node[data-id="events"]')
        ?.getBoundingClientRect();
      const panel = document.querySelector(".inspector").getBoundingClientRect();
      return card?.width > 0 && card.left >= canvas.left && card.right <= canvas.right
        && card.top >= canvas.top && card.bottom <= canvas.bottom
        && panel.width < canvas.width && panel.bottom <= innerHeight
        && document.documentElement.scrollWidth <= innerWidth;
    });
  }
  await page.getByRole("button", { name: "Show full map" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Close note details" }).click();
  const beforeZoom = await camera();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.waitForFunction(
    (previous) =>
      getComputedStyle(document.querySelector(".react-flow__viewport"))
        .transform !== previous,
    beforeZoom,
  );
  const zoomedCamera = await camera();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  assert.equal(await camera(), zoomedCamera);
  await page.getByRole("button", { name: "Fit map", exact: true }).click();
  async function failSave(route) {
    if (route.request().method() !== "PATCH") return route.continue();
    await route.fulfill({
      status: 503,
      json: { message: "The map could not be saved." },
    });
  }
  await page.route("**/api/v1/workspaces/**", failSave);
  await domNote.locator(".graphCard").click();
  await domNote.press("ArrowRight");
  const retry = page.getByRole("button", { name: "Retry save", exact: true });
  await retry.waitFor();
  const unsavedPosition = await notePosition();
  assert.ok(unsavedPosition.x > savedPosition.x);
  await page.unroute("**/api/v1/workspaces/**", failSave);
  const retried = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().includes("/api/v1/workspaces/"),
  );
  await retry.click();
  const retryAck = await retried;
  assert.equal(retryAck.status(), 200);
  savedPosition = (
    await (await page.request.get(retryAck.url())).json()
  ).notes.find((note) => note.id === "dom");
  assert.ok(Math.abs(savedPosition.x - unsavedPosition.x) < 0.01);
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page.getByLabel("Note template").selectOption("Worked example");
  const draft = page.getByLabel("Note", { exact: true });
  assert.match(await draft.inputValue(), /Problem\n\nSteps\n\nTakeaway/);
  await draft.fill("My edited outline");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByLabel("Note template").selectOption("Lecture");
  assert.equal(await draft.inputValue(), "My edited outline");
  await page.getByLabel("Title", { exact: true }).fill("Exam review");
  await page
    .getByLabel("Note", { exact: true })
    .fill("Connect promises to the fetch lifecycle.");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await page
    .locator(".inspector h2")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await page.getByLabel("Connect another note").selectOption("fetch");
  await page
    .locator(".related button")
    .filter({ hasText: "Fetch API" })
    .waitFor();
  await page.reload();
  await domNote.waitFor();
  assert.ok(Math.abs((await notePosition()).x - savedPosition.x) < 0.01);
  await page
    .getByRole("button", { name: "Exam review", exact: true })
    .first()
    .click();
  await page
    .locator(".related button")
    .filter({ hasText: "Fetch API" })
    .waitFor();
  await studyJourney(page, workspaceUrl, browser);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.locator(".loginBtn").waitFor();
  await page.locator(".loginBtn").click();
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await page.getByLabel("Email address").fill("browser@example.test");
  await page.getByRole("button", { name: "Send email", exact: true }).click();
  await page.getByText(/If your account is eligible/).waitFor();
  await page.goto(link);
  await password.fill(replacementPassword);
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  assert.equal(await password.getAttribute("type"), "text");
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  assert.equal(await password.getAttribute("type"), "password");
  await page
    .getByRole("button", { name: "Save password", exact: true })
    .click();
  await page.getByText(/Password updated/).waitFor();
  const phone = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const mobile = await phone.newPage();
  await mobile.goto(origin);
  await mobile.locator(".atlasPreview .miniNode").first().waitFor();
  await mobile.getByRole("button", { name: "Switch to light mode" }).tap();
  await mobile.getByRole("button", { name: "Switch to dark mode" }).tap();
  assert.equal(await mobile.locator("html").getAttribute("data-theme"), "dark");
  await mobile.evaluate(() => document.fonts.ready);
  assert.ok(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await mobile.getByRole("button", { name: "Reveal answer" }).tap();
  await mobile.getByRole("button", { name: "Remembered" }).tap();
  await mobile.goto(workspaceUrl);
  await mobile.getByLabel("Email address").fill("browser@example.test");
  const mobilePassword = mobile.getByLabel("Password", { exact: true });
  await mobilePassword.fill(replacementPassword);
  await mobile
    .getByRole("button", { name: "Show password", exact: true })
    .tap();
  assert.equal(await mobilePassword.getAttribute("type"), "text");
  await mobile
    .getByRole("button", { name: "Hide password", exact: true })
    .tap();
  assert.equal(await mobilePassword.inputValue(), replacementPassword);
  await mobile
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await mobile
    .locator(".noteList button")
    .filter({ hasText: "Exam review" })
    .waitFor();
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await resumeReview(mobile);
  const opener = mobile.getByRole("button", { name: "Open navigation" });
  await opener.tap();
  const drawer = mobile.getByRole("dialog", { name: "Workspace navigation" });
  await drawer.waitFor();
  await drawer.getByLabel("Search notes").fill("Exam review");
  await drawer.getByRole("button", { name: "Exam review", exact: true }).tap();
  await mobile
    .locator(".inspector h2")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await mobile.getByRole("button", { name: "Close note details" }).tap();
  await opener.tap();
  await drawer.getByLabel("Search notes").fill("");
  await mobile.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  await mobile.locator(".noteList button").first().click();
  await mobile.getByRole("button", { name: "Edit note", exact: true }).click();
  await mobile.getByLabel("Title", { exact: true }).fill("Saved on phone");
  await mobile.getByRole("button", { name: "Save note", exact: true }).click();
  await mobile
    .locator(".inspector h2")
    .filter({ hasText: "Saved on phone" })
    .waitFor();
  await mobile.reload();
  await mobile
    .locator(".noteList button")
    .filter({ hasText: "Saved on phone" })
    .waitFor();
  assert.deepEqual(errors, []);
  if (process.argv.includes("--measure"))
    await measureCanvas(
      browser,
      phone,
      origin,
      (await User.findOne({ email: "browser@example.test" }))._id,
    );
  console.log("Desktop and mobile browser journeys passed.");
} finally {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
  await mongoose.disconnect();
  await db.stop();
}
