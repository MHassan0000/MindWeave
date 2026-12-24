import mongoose from "mongoose";
const { Schema, model } = mongoose;
const accountLink = new Schema(
  {
    digest: { type: String, required: true },
    expires: { type: Date, required: true },
  },
  { _id: false },
);
export const User = model(
  "User",
  new Schema(
    {
      email: { type: String, required: true, unique: true },
      name: { type: String, required: true },
      passwordHash: String,
      verified: { type: Boolean, default: false },
      generation: { type: Number, default: 0 },
      verifyLinks: { type: [accountLink], default: undefined },
      resetLinks: { type: [accountLink], default: undefined },
      verifyDigest: String,
      verifyExpiry: Date,
      resetDigest: String,
      resetExpiry: Date,
    },
    { timestamps: true },
  ),
);
const workspace = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    importKey: String,
    version: { type: Number, default: 1 },
    notes: { type: [Schema.Types.Mixed], default: [] },
    connections: { type: [Schema.Types.Mixed], default: [] },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true },
);
workspace.index({ owner: 1, updatedAt: -1 });
workspace.index(
  { owner: 1, importKey: 1 },
  { unique: true, partialFilterExpression: { importKey: { $type: "string" } } },
);
export const Workspace = model("Workspace", workspace);
const throttle = new Schema({
  _id: String,
  hits: Number,
  expires: { type: Date, expires: 0 },
});
export const Throttle = model("Throttle", throttle);

// Each workspace has at most one active study queue and one published edition.
const reviewSchema = new Schema({
  _id: Schema.Types.ObjectId,
  owner: { type: Schema.Types.ObjectId, required: true },
  topic: String,
  queue: [String],
  total: Number,
  step: String,
  reminders: {
    type: [new Schema({ topic: String, due: String }, { _id: false })],
    default: undefined,
  },
});
reviewSchema.index(
  { owner: 1 },
  { partialFilterExpression: { "reminders.0": { $exists: true } } },
);
export const Review = model("Review", reviewSchema);
export const Publication = model(
  "Publication",
  new Schema({
    _id: Schema.Types.ObjectId,
    token: { type: String, unique: true },
    revision: Number,
    expiresAt: { type: Date, expires: 0 },
    sheet: Schema.Types.Mixed,
  }),
);
