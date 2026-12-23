import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const attachmentSchema = new mongoose.Schema(
  {
    file: { type: ObjectId, required: true },
    kind: { type: String, enum: ["image", "voice", "file"], required: true },
    name: String,
    mime: String,
    size: Number,
    width: Number,
    height: Number,
    duration: Number,
    waveform: { type: [Number], default: undefined },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: ObjectId, ref: "Conversation", required: true },
    sender: { type: ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["message", "system", "call"], default: "message" },
    content: { type: String, default: "", trim: true },
    attachments: [attachmentSchema],
    replyTo: { type: ObjectId, ref: "Message" },
    reactions: [{ _id: false, user: { type: ObjectId, ref: "User" }, emoji: String }],
    /** What happened, for type "system". Names are copied so the line survives later changes. */
    system: { event: String, targets: { type: [String], default: undefined }, value: String },
    /** A person passed on in a chat, so that others can add them. */
    contact: { type: ObjectId, ref: "User" },
    /** What this message answers, when it answers a status. Copied, because the status is gone after a day. */
    status: { type: new mongoose.Schema({ kind: String, text: String }, { _id: false }), default: undefined },
    /** How a call went, for type "call". The sender is whoever called. */
    call: {
      type: new mongoose.Schema({ kind: String, outcome: String, seconds: Number }, { _id: false }),
      default: undefined,
    },
    forwarded: { type: Boolean, default: false },
    clientId: String,
    editedAt: Date,
    deletedAt: Date,
    deletedFor: [{ type: ObjectId, ref: "User" }],
  },
  { timestamps: true },
);

messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });
messageSchema.index({ "attachments.file": 1 }, { sparse: true });
// A retry carries the same clientId, so it can never be stored twice.
messageSchema.index(
  { sender: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: "string" } } },
);

export default mongoose.model("Message", messageSchema);
