import mongoose from "mongoose";
import { pairKey } from "../utils/ids.js";

const userRef = { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true };

const friendshipSchema = new mongoose.Schema(
  {
    requester: userRef,
    recipient: userRef,
    status: { type: String, enum: ["pending", "accepted"], default: "pending" },
    pairKey: { type: String },
  },
  { timestamps: true },
);

// One friendship per pair, in either direction.
friendshipSchema.index(
  { pairKey: 1 },
  { unique: true, partialFilterExpression: { pairKey: { $type: "string" } } },
);

friendshipSchema.pre("validate", function () {
  this.pairKey = pairKey(this.requester, this.recipient);
});

export default mongoose.model("Friendship", friendshipSchema);
