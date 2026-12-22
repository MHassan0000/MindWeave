import { z } from "zod";

export const title = z.string().trim().min(1).max(120);
export const mapCoordinateLimit = 100000;
const coordinate = z
  .number()
  .finite()
  .min(-mapCoordinateLimit)
  .max(mapCoordinateLimit);
export const notePositionSchema = z.object({
  id: z.string().min(1).max(128),
  x: coordinate,
  y: coordinate,
});
const note = z.object({
  id: z.string().min(1).max(128),
  title,
  content: z.string().max(10000),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(12)
    .transform((tags) => [
      ...new Map(tags.map((t) => [t.toLowerCase(), t])).values(),
    ]),
  x: coordinate,
  y: coordinate,
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
});
export const mapSchema = z
  .object({
    version: z.literal(1).default(1),
    name: title.default("Imported workspace"),
    notes: z.array(note).max(500),
    connections: z
      .array(z.object({ source: z.string(), target: z.string() }))
      .max(2000),
  })
  .superRefine((map, ctx) => {
    const ids = new Set(map.notes.map((n) => n.id));
    if (ids.size !== map.notes.length)
      ctx.addIssue({ code: "custom", message: "Each note needs a unique ID." });
    const pairs = new Set();
    for (const edge of map.connections) {
      const key = JSON.stringify([edge.source, edge.target].sort());
      if (
        !ids.has(edge.source) ||
        !ids.has(edge.target) ||
        edge.source === edge.target ||
        pairs.has(key)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "A connection is duplicated or has an invalid endpoint.",
        });
        break;
      }
      pairs.add(key);
    }
    if (
      new TextEncoder().encode(JSON.stringify(map)).length >
      3.5 * 1024 * 1024
    )
      ctx.addIssue({ code: "custom", message: "Workspace exceeds 3.5 MiB." });
  });
