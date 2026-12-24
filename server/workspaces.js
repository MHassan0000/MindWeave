import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Workspace, Review, Publication } from "./models.js";
import { listReminders, searchNotes, study } from "./study.js";
import { mapSchema, title, notePositionSchema } from "../shared/map.js";
import { requireUser, fail } from "./auth.js";
export const workspaces = Router();
workspaces.use(requireUser);
workspaces.get("/search", searchNotes);
workspaces.get("/reviews", listReminders);
const project = (w) => ({
  id: String(w._id),
  name: w.name,
  revision: w.revision,
  updatedAt: w.updatedAt,
  version: 1,
  notes: w.notes,
  connections: w.connections,
});
workspaces.get("/", async (req, res) => {
  res.json(
    await Workspace.aggregate([
      { $match: { owner: req.user._id } },
      { $sort: { updatedAt: -1 } },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          name: 1,
          updatedAt: 1,
          revision: 1,
          noteCount: { $size: "$notes" },
        },
      },
    ]),
  );
});
workspaces.post("/", async (req, res) => {
  res.status(201).json(
    project(
      await Workspace.create({
        owner: req.user._id,
        name: title.parse(req.body.name),
      }),
    ),
  );
});
workspaces.post("/import", async (req, res) => {
  const data = mapSchema.parse(req.body);
  const filter = {
    owner: req.user._id,
    importKey: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
  };
  let row;
  try {
    row = await Workspace.findOneAndUpdate(
      filter,
      { $setOnInsert: data },
      { upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    row = await Workspace.findOne(filter);
  }
  res.json(project(row));
});
workspaces.use("/:id", (req, res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id))
    throw fail(404, "Workspace not found.");
  next();
});
const lookup = (req) => ({ _id: req.params.id, owner: req.user._id });
workspaces.use("/:id/study", study);
workspaces.get("/:id", async (req, res) => {
  const row = await Workspace.findOne(lookup(req)).lean();
  if (!row) throw fail(404, "Workspace not found.");
  res.json(project(row));
});
const revision = z.number().int().nonnegative();
async function staleOrMissing(req) {
  if (!(await Workspace.exists(lookup(req))))
    throw fail(404, "Workspace not found.");
  throw fail(
    409,
    "Another session changed this workspace. Download your draft and reload the saved version before trying again.",
  );
}
workspaces.put("/:id", async (req, res) => {
  const map = mapSchema.parse(req.body);
  const row = await Workspace.findOneAndUpdate(
    { ...lookup(req), revision: revision.parse(req.body.revision) },
    { $set: map, $inc: { revision: 1 } },
    { returnDocument: "after" },
  );
  if (!row) await staleOrMissing(req);
  res.json(project(row));
});
workspaces.patch("/:id", async (req, res) => {
  const input = z
    .object({
      revision,
      positions: z.array(notePositionSchema).min(1).max(500),
    })
    .parse(req.body);
  const filter = { ...lookup(req), revision: input.revision };
  const row = await Workspace.findOne(filter).lean();
  if (!row) await staleOrMissing(req);
  const indices = new Map(row.notes.map((note, index) => [note.id, index]));
  const changes = {};
  for (const { id, x, y } of input.positions) {
    const index = indices.get(id);
    if (index === undefined)
      throw fail(400, "Each moved note must exist and appear only once.");
    indices.delete(id);
    Object.assign(row.notes[index], { x, y });
    changes["notes." + index + ".x"] = x;
    changes["notes." + index + ".y"] = y;
  }
  // Longer coordinates still count toward the portable map's size limit.
  mapSchema.parse(row);
  const result = await Workspace.updateOne(filter, {
    $set: changes,
    $inc: { revision: 1 },
  });
  if (!result.matchedCount) await staleOrMissing(req);
  res.json({ revision: input.revision + 1 });
});
workspaces.delete("/:id", async (req, res) => {
  const result = await Workspace.deleteOne({
    ...lookup(req),
    revision: revision.parse(req.body.revision),
  });
  if (!result.deletedCount) await staleOrMissing(req);
  await Promise.all([
    Review.deleteOne({ _id: req.params.id }),
    Publication.deleteOne({ _id: req.params.id }),
  ]);
  res.sendStatus(204);
});
