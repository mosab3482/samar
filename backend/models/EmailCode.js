import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

const DAY_SECONDS = 24 * 60 * 60;

/** A six-digit code sent by email, to confirm an address or to replace a forgotten password. */
const emailCodeSchema = new mongoose.Schema(
  {
    /** Known only to the browser that asked, so a code typed elsewhere cannot finish someone else's request. */
    _id: { type: String, default: () => randomBytes(24).toString("base64url") },
    purpose: { type: String, enum: ["signup", "reset"], required: true },
    /** The address or username as it was typed. Mails are counted by it. */
    key: { type: String, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    /** The account to create once the address is confirmed. */
    signup: {
      type: new mongoose.Schema({ fullName: String, username: String, email: String, password: String }, { _id: false }),
      default: undefined,
    },
    /** Whose password to replace. Empty when the name has no account: the answers are the same either way. */
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

emailCodeSchema.index({ purpose: 1, key: 1, createdAt: 1 });
emailCodeSchema.index({ createdAt: 1 }, { expireAfterSeconds: DAY_SECONDS });

export default mongoose.model("EmailCode", emailCodeSchema);
