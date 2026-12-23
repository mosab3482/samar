import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const memberSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["member", "admin"], default: "member" },
    /** Messages sent before this moment stay hidden. Empty means the whole history. */
    joinedAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
    muted: { type: Boolean, default: false },
    archived: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false },
  },
  { _id: false },
);

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["direct", "group"], default: "direct" },
    members: [memberSchema],
    /** Set on direct chats only, so a pair can never get two of them. */
    directKey: { type: String },
    name: { type: String, trim: true, maxLength: 50 },
    description: { type: String, trim: true, maxLength: 200, default: "" },
    avatar: { type: String, default: "" },
    pinnedMessages: [{ type: ObjectId, ref: "Message" }],
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

conversationSchema.index({ "members.user": 1, lastActivityAt: -1 });
conversationSchema.index(
  { directKey: 1 },
  { unique: true, partialFilterExpression: { directKey: { $type: "string" } } },
);

export default mongoose.model("Conversation", conversationSchema);
