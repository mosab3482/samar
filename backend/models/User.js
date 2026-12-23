import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    connectCode: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true, maxLength: 40 },
    username: { type: String, required: true, trim: true, maxLength: 20, unique: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true, select: true },
    avatar: { type: String, default: "" },
    bio: { type: String, default: "", trim: true, maxLength: 140 },
    lastSeenAt: { type: Date, default: null },
    blocked: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    privacy: {
      presence: { type: Boolean, default: true },
      readReceipts: { type: Boolean, default: true },
      /** Whether others can find this person by username. */
      findable: { type: Boolean, default: true },
    },
    /** Friends who are not shown this person's statuses. */
    statusHiddenFrom: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    /** Raised to invalidate every session issued before. */
    tokenVersion: { type: Number, default: 0 },
    /** Only for people inside a demo, who are erased together when it ends. */
    demo: { type: new mongoose.Schema({ sandbox: String, role: String, expiresAt: Date }, { _id: false }), default: undefined },
  },
  { timestamps: true },
);

userSchema.index({ "demo.expiresAt": 1 }, { sparse: true });

export default mongoose.model("User", userSchema);
