import assert from "node:assert/strict";
import { Publication, Workspace } from "../server/models.js";

export function fullMap(index) {
  const notes = Array.from({ length: 500 }, (_, i) => ({
    id: "n" + i,
    title: "Lecture " + i,
    content: ("Lecture notes for topic " + i + ". ").repeat(45) + "[linear]",
    tags: ["course-" + index],
    x: (i % 25) * 270,
    y: Math.floor(i / 25) * 220,
  }));
  const connections = notes.flatMap((n, i) =>
    [1, 2, 3, 4].map((k) => ({
      source: n.id,
      target: notes[(i + k) % notes.length].id,
    })),
  );
  return { version: 1, name: "Benchmark course " + index, notes, connections };
}
export async function studyChecks({ owner, other, device, guest, sample }) {
  const workspace = (
    await owner.write("post", "/workspaces/import", {
      ...sample,
      name: "Revision checks",
    })
  ).body;
  const path = "/workspaces/" + workspace.id,
    study = path + "/study";
  const write = (method, route, data) =>
    owner.write(method, study + route, data);
  const search = "/workspaces/search?q=Fundamentals";
  const matches = (await owner.get(search).expect(200)).body.results;
  assert.ok(new Set(matches.map((r) => r.workspace)).size >= 2);
  assert.deepEqual((await other.get(search).expect(200)).body.results, []);
  await guest.get(search).expect(401);
  await other.get(study + "/review").expect(404);
  const move = { revision: 0, positions: [{ id: "dom", x: -90, y: 12 }] };
  assert.equal((await other.write("patch", path, move)).status, 404);
  assert.equal(
    (await owner.write("patch", path, { ...move, revision: 6 })).status,
    409,
  );
  assert.equal(
    (
      await owner.write("patch", path, {
        ...move,
        positions: [...move.positions, ...move.positions],
      })
    ).status,
    400,
  );
  const start = await write("post", "/review", {
    topic: "dom",
    previous: null,
  });
  assert.equal(start.status, 200, JSON.stringify(start.body));
  const review = start.body;
  assert.equal(review.card.id, "dom");
  const answer = { card: "dom", step: review.step, answer: "again" };
  const repeats = await Promise.all([
    write("post", "/review/answer", answer),
    device.write("post", study + "/review/answer", answer),
  ]);
  assert.deepEqual(repeats[0].body, repeats[1].body);
  const next = (await device.get(study + "/review").expect(200)).body;
  assert.equal(next.remaining, review.remaining);
  assert.notEqual(next.card.id, "dom");
  assert.equal((await owner.get(path)).body.revision, 0);
  assert.equal(
    (await write("post", "/review", { topic: "dom", previous: null })).status,
    409,
  );
  const pub = { revision: 0, days: 7, previous: null };
  assert.equal(
    (await other.write("put", study + "/publication", pub)).status,
    404,
  );
  const edition = await write("put", "/publication", pub);
  assert.equal(edition.status, 200, JSON.stringify(edition.body));
  const url = "/sheets/" + edition.body.token;
  const publicCopy = await guest.get(url).expect(200);
  assert.match(publicCopy.headers["cache-control"], /no-store/);
  assert.deepEqual(Object.keys(publicCopy.body).sort(), [
    "connections",
    "name",
    "notes",
  ]);
  assert.deepEqual(Object.keys(publicCopy.body.notes[0]).sort(), [
    "content",
    "id",
    "tags",
    "title",
  ]);
  const solo = {
    ...workspace,
    notes: workspace.notes
      .filter((n) => n.id === "dom")
      .map((n) => ({ ...n, title: "Edited after publishing" })),
    connections: [],
  };
  assert.equal((await owner.write("put", path, solo)).status, 200);
  assert.deepEqual((await guest.get(url)).body, publicCopy.body);
  const remaining = (await device.get(study + "/review")).body;
  assert.equal(remaining.card.title, "Edited after publishing");
  assert.equal(remaining.remaining, 1);
  assert.equal(
    (
      await device.write("post", study + "/review/answer", {
        step: remaining.step,
        card: "dom",
        answer: "got-it",
      })
    ).body.card,
    null,
  );
  const single = await write("post", "/review", {
    topic: "dom",
    previous: (await device.get(study + "/review")).body.step,
  });
  assert.equal(single.body.total, 1);
  assert.equal(
    (
      await write("put", "/publication", {
        ...pub,
        previous: edition.body.token,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await write("put", "/publication", {
        ...pub,
        revision: 1,
        previous: edition.body.token,
      })
    ).body.token,
    edition.body.token,
  );
  assert.equal(
    (await guest.get(url)).body.notes[0].title,
    "Edited after publishing",
  );
  assert.equal((await owner.write("put", url, solo)).status, 404);
  assert.equal(
    (await write("delete", "/publication", { token: edition.body.token }))
      .status,
    204,
  );
  await guest.get(url).expect(404);
  const expiring = await write("put", "/publication", { ...pub, revision: 1 });
  assert.notEqual(expiring.body.token, edition.body.token);
  await Publication.updateOne(
    { _id: workspace.id },
    { $set: { expiresAt: new Date(0) } },
  );
  await guest.get("/sheets/" + expiring.body.token).expect(404);
  const last = await write("put", "/publication", { ...pub, revision: 1 });
  assert.equal(last.status, 200);
  assert.equal(
    (await owner.write("delete", path, { revision: 1 })).status,
    204,
  );
  await guest.get("/sheets/" + last.body.token).expect(404);
  await device.get(study + "/review").expect(404);
}

export async function measureLibrary(owner, userId) {
  const fixtures = Array.from({ length: 10 }, (_, i) => ({
    ...fullMap(i),
    owner: userId,
  }));
  const inserted = await Workspace.insertMany(fixtures);
  const url = "/workspaces/search?q=" + encodeURIComponent("[linear]");
  const first = (await owner.get(url).expect(200)).body;
  assert.equal(first.results.length, 20);
  assert.equal(first.next, 20);
  assert.match(first.results[0].excerpt, /\[linear\]/);
  const second = (await owner.get(url + "&offset=20").expect(200)).body;
  assert.notEqual(first.results[0].note, second.results[0].note);
  const timings = [];
  // A miss scans every embedded note. Include first-page hits and misses.
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    await owner
      .get(i % 2 ? url : "/workspaces/search?q=no-such-lecture")
      .expect(200);
    timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  console.log(
    "Library search warm p95 (10 x 500 notes, hit/miss):",
    Math.round(timings[18]),
    "ms",
  );
  await Workspace.deleteMany({ _id: { $in: inserted.map((row) => row._id) } });
}
