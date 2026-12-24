import { Router } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Workspace, Review, Publication, Throttle } from "./models.js";
import { fail } from "./auth.js";

export async function searchNotes(req, res) {
  const query = z.string().trim().min(1).max(120).parse(req.query.q);
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .default(0)
    .parse(req.query.offset);
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const literal = new RegExp(escaped, "i");
  const size = 20;
  const rows = await Workspace.aggregate([
    { $match: { owner: req.user._id } },
    { $sort: { _id: 1 } },
    { $unwind: "$notes" },
    {
      $match: {
        $or: ["notes.title", "notes.content", "notes.tags"].map((key) => ({
          [key]: literal,
        })),
      },
    },
    { $skip: offset },
    { $limit: size + 1 },
    {
      $project: {
        _id: 0,
        workspace: { $toString: "$_id" },
        name: 1,
        note: "$notes.id",
        title: "$notes.title",
        content: "$notes.content",
        tags: "$notes.tags",
      },
    },
  ]);
  const results = rows.slice(0, size).map(({ content, ...item }) => {
    const start = Math.max(0, content.search(literal) - 45);
    return {
      ...item,
      excerpt:
        (start ? "…" : "") +
        content.slice(start, start + 150) +
        (content.length > start + 150 ? "…" : ""),
    };
  });
  res.json({ results, next: rows.length > size ? offset + size : null });
}

function neighbors(map, id) {
  return map.connections
    .filter((edge) => edge.source === id || edge.target === id)
    .map((edge) => (edge.source === id ? edge.target : edge.source));
}
const cardFields = ({ id, title, content, tags }) => ({
  id,
  title,
  content,
  tags,
});
function reviewState(map, review) {
  if (!review) return null;
  const notes = new Map(map.notes.map((note) => [note.id, note]));
  const queue = review.queue.filter((id) => notes.has(id));
  const card = notes.get(queue[0]);
  return {
    topic: review.topic,
    step: review.step,
    due:
      review.reminders?.find((item) => item.topic === review.topic)?.due ??
      null,
    total: review.total,
    remaining: queue.length,
    card: card ? cardFields(card) : null,
    related: card
      ? neighbors(map, card.id)
          .map((id) => notes.get(id)?.title)
          .filter(Boolean)
      : [],
  };
}
const edition = (row) =>
  row
    ? { token: row.token, expiresAt: row.expiresAt, revision: row.revision }
    : null;
export const study = Router({ mergeParams: true });
study.use(async (req, res, next) => {
  req.studyMap = await Workspace.findOne({
    _id: req.params.id,
    owner: req.user._id,
  }).lean();
  if (!req.studyMap) throw fail(404, "Workspace not found.");
  next();
});
const reviewKey = (req) => ({ _id: req.studyMap._id, owner: req.user._id });
study.get("/review", async (req, res) => {
  res.json(
    reviewState(req.studyMap, await Review.findOne(reviewKey(req)).lean()),
  );
});
study.post("/review", async (req, res) => {
  const { topic, previous } = z
    .object({
      topic: z.string().min(1).max(128),
      previous: z.uuid().nullable(),
    })
    .parse(req.body);
  const map = req.studyMap;
  if (!map.notes.some((n) => n.id === topic))
    throw fail(404, "This note has been deleted.");
  const queue = [topic, ...neighbors(map, topic)];
  const fields = { topic, queue, total: queue.length, step: randomUUID() };
  let row;
  try {
    row = await Review.findOneAndUpdate(
      { ...reviewKey(req), step: previous },
      { $set: fields },
      { upsert: previous === null, returnDocument: "after" },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!row)
    throw fail(
      409,
      "Your review changed on another device. Reopen it to continue.",
    );
  res.json(reviewState(map, row));
});
study.post("/review/answer", async (req, res) => {
  const { step, card, answer } = z
    .object({
      step: z.uuid(),
      card: z.string().min(1).max(128),
      answer: z.enum(["again", "got-it"]),
    })
    .parse(req.body);
  const key = reviewKey(req);
  let row = await Review.findOne(key).lean();
  if (!row) throw fail(404, "Start a review first.");
  const map = req.studyMap;
  const ids = new Set(map.notes.map((n) => n.id));
  const queue = row.queue.filter((id) => ids.has(id));
  if (row.step === step && queue[0] === card) {
    queue.shift();
    if (answer === "again") queue.push(card);
    row =
      (await Review.findOneAndUpdate(
        { ...key, step },
        {
          $set: { queue, step: randomUUID() },
          ...(!queue.length && { $pull: { reminders: { topic: row.topic } } }),
        },
        { returnDocument: "after" },
      ).lean()) ?? (await Review.findOne(key).lean());
  }
  res.json(reviewState(map, row));
});
// Add calendar days in the student's zone, including across DST and year boundaries.
export function studyDay(zone, days = 0, now = new Date()) {
  const timeZone = z.string().min(1).max(100).parse(zone);
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    throw fail(400, "Choose a valid time zone.");
  }
  const fields = Object.fromEntries(
    parts.map(({ type, value }) => [type, Number(value)]),
  );
  return new Date(Date.UTC(fields.year, fields.month - 1, fields.day + days))
    .toISOString()
    .slice(0, 10);
}

study.put("/review/schedule", async (req, res) => {
  const { step, days, zone } = z
    .object({
      step: z.uuid(),
      days: z.union([z.literal(1), z.literal(7)]),
      zone: z.string(),
    })
    .parse(req.body);
  const due = studyDay(zone, days);
  const filter = { ...reviewKey(req), step };
  const row = await Review.findOne(filter).lean();
  if (!row || reviewState(req.studyMap, row).remaining)
    throw fail(409, "Finish the current review before scheduling it.");
  const ids = new Set(req.studyMap.notes.map((note) => note.id));
  if (!ids.has(row.topic)) throw fail(404, "This topic has been deleted.");
  const reminders = (row.reminders ?? []).filter(
    (item) => ids.has(item.topic) && item.topic !== row.topic,
  );
  reminders.push({ topic: row.topic, due });
  const saved = await Review.findOneAndUpdate(
    filter,
    { $set: { reminders } },
    { returnDocument: "after" },
  ).lean();
  if (!saved) throw fail(409, "Your review changed. Refresh it to continue.");
  res.json(reviewState(req.studyMap, saved));
});

export async function listReminders(req, res) {
  const today = studyDay(req.query.zone);
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .default(0)
    .parse(req.query.offset);
  const results = await Review.aggregate([
    { $match: { owner: req.user._id, "reminders.0": { $exists: true } } },
    {
      $lookup: {
        from: Workspace.collection.name,
        localField: "_id",
        foreignField: "_id",
        pipeline: [
          { $match: { owner: req.user._id } },
          { $project: { name: 1, "notes.id": 1, "notes.title": 1 } },
        ],
        as: "workspace",
      },
    },
    { $unwind: "$workspace" },
    { $unwind: "$reminders" },
    {
      $set: {
        note: {
          $filter: {
            input: "$workspace.notes",
            as: "note",
            cond: { $eq: ["$$note.id", "$reminders.topic"] },
          },
        },
      },
    },
    { $unwind: "$note" },
    { $sort: { "reminders.due": 1, _id: 1, "note.id": 1 } },
    { $skip: offset },
    { $limit: 21 },
    {
      $project: {
        _id: 0,
        workspace: { $toString: "$_id" },
        name: "$workspace.name",
        topic: "$note.id",
        title: "$note.title",
        due: "$reminders.due",
      },
    },
  ]);
  res.json({
    today,
    results: results.slice(0, 20),
    next: results.length > 20 ? offset + 20 : null,
  });
}

study.get("/publication", async (req, res) => {
  res.json(
    edition(
      await Publication.findOne({
        _id: req.studyMap._id,
        expiresAt: { $gt: new Date() },
      })
        .select("-sheet")
        .lean(),
    ),
  );
});
study.put("/publication", async (req, res) => {
  const { revision, days, previous } = z
    .object({
      revision: z.number().int().nonnegative(),
      days: z.number().int().min(1).max(30),
      previous: z.string().length(48).nullable(),
    })
    .parse(req.body);
  const map = req.studyMap;
  if (map.revision !== revision)
    throw fail(
      409,
      "The map changed. Reload it to preview the latest edition.",
    );
  const hour = Math.floor(Date.now() / 3600000);
  const usage = await Throttle.findByIdAndUpdate(
    "publish:" + req.user._id + ":" + hour,
    {
      $inc: { hits: 1 },
      $setOnInsert: { expires: new Date((hour + 1) * 3600000) },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (usage.hits > 30)
    throw fail(429, "Publication limit reached. Try again next hour.");
  const now = new Date();
  const filter = previous
    ? { token: previous, expiresAt: { $gt: now }, revision: { $lte: revision } }
    : { expiresAt: { $lte: now } };
  const sheet = {
    name: map.name,
    notes: map.notes.map(cardFields),
    connections: map.connections.map(({ source, target }) => ({
      source,
      target,
    })),
  };
  let row;
  try {
    row = await Publication.findOneAndUpdate(
      { _id: map._id, ...filter },
      {
        $set: {
          sheet,
          revision,
          token: previous ?? randomBytes(24).toString("hex"),
          expiresAt: new Date(+now + days * 86400000),
        },
      },
      { upsert: !previous, returnDocument: "after" },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!row)
    throw fail(409, "The shared link changed. Reopen sharing to continue.");
  res.json(edition(row));
});
study.delete("/publication", async (req, res) => {
  const token = z.string().length(48).parse(req.body.token);
  await Publication.deleteOne({ _id: req.studyMap._id, token });
  res.sendStatus(204);
});
export async function readSheet(req, res) {
  const token = req.params.token;
  const row =
    /^[a-f0-9]{48}$/.test(token) &&
    (await Publication.findOne({
      token,
      expiresAt: { $gt: new Date() },
    }).lean());
  if (!row || !(await Workspace.exists({ _id: row._id })))
    throw fail(
      404,
      "This revision sheet is unavailable. Its link may have expired or been revoked.",
    );
  res.json(row.sheet);
}
