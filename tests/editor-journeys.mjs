import assert from "node:assert/strict";
import { Workspace } from "../server/models.js";
import { fullMap } from "./study-checks.js";

const button = (page, name) => page.getByRole("button", { name, exact: true });
export async function historyJourney(page, workspaceUrl, before, after) {
  const path = "/api/v1/workspaces/" + workspaceUrl.split("/").pop();
  const read = async () =>
    (await page.request.get(new URL(path, workspaceUrl).href)).json();
  const commit = async (action) => {
    const wait = page.waitForResponse(
      (r) =>
        r.request().method() === "PUT" && new URL(r.url()).pathname === path,
    );
    await action();
    const response = await wait;
    assert.equal(response.status(), 200);
    await page.getByText("Saved to your library", { exact: true }).waitFor();
  };
  await page.locator('.react-flow__node[data-id="dom"] .graphCard').click();
  page.once("dialog", (d) => d.accept());
  await commit(() => button(page, "Delete note").click());
  assert.ok(!(await read()).notes.some((n) => n.id === "dom"));
  await commit(() => button(page, "Undo").click());
  const restored = await read();
  assert.deepEqual(
    restored.notes.find((n) => n.id === "dom"),
    after,
  );
  assert.ok(
    restored.connections.some((e) => e.source === "dom" || e.target === "dom"),
  );
  await commit(() => page.keyboard.press("Control+z"));
  const original = (await read()).notes.find((n) => n.id === "dom");
  assert.equal(original.x, before.x);
  assert.equal(original.y, before.y);
  await commit(() => page.keyboard.press("Control+Shift+z"));
  assert.deepEqual(
    (await read()).notes.find((n) => n.id === "dom"),
    after,
  );
}

export async function studyJourney(page, workspaceUrl, browser) {
  const base = new URL(workspaceUrl).origin;
  await button(page, "Workspace library").click();
  await page.getByLabel("Search all course notes").fill("Exam review");
  const result = page.getByRole("link", { name: /Exam review/ });
  await result.focus();
  await result.press("Enter");
  await page
    .locator(".inspector h2")
    .filter({ hasText: "Exam review" })
    .waitFor();
  assert.ok(page.url().includes("?note="));
  await page.reload();
  await page
    .locator(".inspector h2")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await page.goBack();
  await page.getByLabel("Search all course notes").waitFor();
  assert.equal(
    await page.getByLabel("Search all course notes").inputValue(),
    "Exam review",
  );
  await result.click();
  await button(page, "Review this topic").click();
  await button(page, "Start review").click();
  await page
    .locator(".studyCard h3")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await button(page, "Reveal note").click();
  await button(page, "Again").click();
  await page
    .locator(".studyCard h3")
    .filter({ hasText: "Fetch API" })
    .waitFor();
  await button(page, "Reveal note").click();
  await button(page, "Got it").click();
  await page
    .locator(".studyCard h3")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await button(page, "Close dialog").click();
  await button(page, "Share revision sheet").click();
  await page.getByText("Preview revision sheet", { exact: true }).click();
  await page
    .locator(".sheetPreview article h3")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await button(page, "Publish sheet").click();
  const field = page.getByLabel("Shared link", { exact: true });
  await field.waitFor();
  const link = await field.inputValue();
  const guest = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
  });
  const sheet = await guest.newPage();
  await sheet.goto(link);
  await sheet
    .locator("article h3")
    .filter({ hasText: "Exam review" })
    .waitFor();
  assert.equal(
    await sheet.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await button(page, "Revoke link").click();
  await button(page, "Publish sheet").waitFor();
  await sheet.reload();
  await sheet.getByRole("alert").filter({ hasText: "unavailable" }).waitFor();
  await guest.close();
  await button(page, "Close dialog").click();
  // Open the same saved search result after another editor deletes its note.
  const selected = new URLSearchParams(page.url().split("?")[1]).get("note");
  const other = await page.context().newPage();
  await other.goto(page.url());
  other.once("dialog", (d) => d.accept());
  await button(other, "Delete note").click();
  await button(other, "Undo").waitFor({ state: "visible" });
  await other.locator(".inspector").waitFor({ state: "hidden" });
  await page.reload();
  await page
    .getByText("This note is no longer in this workspace.", { exact: false })
    .waitFor();
  await button(other, "Undo").click();
  await other
    .getByRole("button", { name: "Exam review", exact: true })
    .waitFor();
  // A stale tab cannot overwrite a newer layout. A reload clears its undo stack.
  await page.reload();
  await page
    .locator(".inspector h2")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await button(page, "Rename workspace").click();
  await page.getByLabel("Workspace name").fill("My revision course");
  await button(page, "Save name").click();
  await page.getByRole("heading", { name: "My revision course" }).waitFor();
  await other.reload();
  await button(other, "Rename workspace").click();
  await other.getByLabel("Workspace name").fill("Browser study map");
  await button(other, "Save name").click();
  await other.getByRole("heading", { name: "Browser study map" }).waitFor();
  await button(page, "Undo").click();
  await button(page, "Download draft").waitFor();
  await button(page, "Reload saved map").click();
  await page.getByRole("heading", { name: "Browser study map" }).waitFor();
  assert.ok(await button(page, "Undo").isDisabled());
  assert.ok(selected);
  await other.close();
  assert.equal(new URL(link).origin, base);
}

export async function resumeReview(mobile) {
  await button(mobile, "Study review").click();
  await mobile
    .locator(".studyCard h3")
    .filter({ hasText: "Exam review" })
    .waitFor();
  await mobile.getByText("1 of 2 remaining").waitFor();
  await button(mobile, "Reveal note").click();
  await button(mobile, "Got it").click();
  await mobile.getByText(/Review complete/).waitFor();
  await button(mobile, "Tomorrow").click();
  await mobile.getByText(/Scheduled for/).waitFor();
  await button(mobile, "Close dialog").click();
  // Open the reminder from a fresh library load and return to the editor.
  const workspaceUrl = mobile.url();
  await mobile.goto(new URL("/#/library", workspaceUrl).href);
  const reminder = mobile
    .getByRole("region", { name: "Review schedule" })
    .getByRole("link", { name: /Exam review/ });
  await reminder.tap();
  await mobile
    .getByRole("dialog", { name: "Study review" })
    .getByText(/Scheduled for/)
    .waitFor();
  assert.equal(
    await mobile
      .getByLabel("Review topic")
      .locator("option:checked")
      .textContent(),
    "Exam review",
  );
  await button(mobile, "Close dialog").click();
  await mobile.goto(workspaceUrl);
  await mobile.locator(".noteList").waitFor();
}

export async function measureCanvas(browser, phone, origin, owner) {
  const fixture = await Workspace.create({ ...fullMap(0), owner });
  const context = await browser.newContext({
    storageState: await phone.storageState(),
    viewport: { width: 1440, height: 900 },
  });
  try {
    const page = await context.newPage();
    const started = performance.now();
    await page.goto(origin + "/#/workspace/" + fixture.id);
    await page.waitForFunction(
      () => document.querySelectorAll(".react-flow__edge").length === 2000,
      null,
      { timeout: 90000 },
    );
    const opened = performance.now() - started;
    const node = page.locator('.react-flow__node[data-id="n235"]');
    const card = await node.locator(".graphCard").boundingBox();
    const saved = page.waitForResponse(
      (r) =>
        ["PUT", "PATCH"].includes(r.request().method()) &&
        r.url().endsWith(fixture.id),
    );
    const drag = performance.now();
    await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      card.x + card.width / 2 + 30,
      card.y + card.height / 2 + 15,
      { steps: 4 },
    );
    await page.mouse.up();
    const response = await saved;
    assert.equal(response.status(), 200);
    console.log(
      "Full map (500 notes, 2000 links): open",
      Math.round(opened),
      "ms; drag through save",
      Math.round(performance.now() - drag),
      "ms; request",
      response.request().postDataBuffer().length,
      "bytes",
    );
  } finally {
    await context.close();
    await Workspace.deleteOne({ _id: fixture._id });
  }
}
