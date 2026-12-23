import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

export const STATUS_STYLES = ["night", "lamp", "dusk", "palm", "sea", "clay"];

/** A text or a photo that friends can see for a day. */
const statusSchema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: "User", required: true },
    kind: { type: String, enum: ["text", "image"], required: true },
    text: { type: String, default: "", trim: true },
    style: { type: String, enum: STATUS_STYLES, default: "night" },
    file: ObjectId,
    width: Number,
    height: Number,
    viewers: [{ _id: false, user: { type: ObjectId, ref: "User" }, at: Date }],
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

statusSchema.index({ owner: 1, expiresAt: 1 });
// Not a TTL index: the photo behind a status has to be deleted with it.
statusSchema.index({ expiresAt: 1 });
statusSchema.index({ file: 1 }, { sparse: true });

export default mongoose.model("Status", statusSchema);
