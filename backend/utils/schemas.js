import { z } from "zod";
import { STATUS_STYLES } from "../models/Status.js";

const trimmed = (max) => z.string().trim().max(max);
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

const fullName = trimmed(40).min(2);
// bcrypt ignores everything after 72 bytes, so longer passwords would be weaker than they look.
const newPassword = z
  .string()
  .min(8, "Use at least 8 characters")
  .refine((value) => Buffer.byteLength(value) <= 72, "This password is too long");

const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/, "3 to 20 letters, numbers or _");

const lang = z.enum(["ar", "en"]).default("ar");

export const registerSchema = z.object({
  lang,
  fullName,
  username,
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email")),
  password: newPassword,
});

export const demoSchema = z.object({ lang });

const codeId = z.string().regex(/^[\w-]{1,64}$/);
const emailCode = z.string().trim().regex(/^\d{6}$/, "The code has 6 digits");
export const resendSchema = z.object({ id: codeId, lang });
export const verifySchema = z.object({ id: codeId, code: emailCode });

const identifier = z.string().trim().min(1).max(254);
export const forgotSchema = z.object({ identifier, lang });
export const resetSchema = z.object({ id: codeId, code: emailCode, newPassword });

export const loginSchema = z.object({
  identifier,
  password: z.string().min(1).max(200),
});

export const passwordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword });

export const profileSchema = z
  .object({
    fullName,
    bio: trimmed(140),
    username,
    privacy: z.object({ presence: z.boolean(), readReceipts: z.boolean(), findable: z.boolean() }).partial(),
  })
  .partial();

const connectCode = z.string().trim().regex(/^\d{6}$/, "A Connect ID has 6 digits");
// People write their name with or without the @. Older accounts may have letters that new ones cannot.
const handle = z.string().trim().transform((value) => value.replace(/^@/, "")).pipe(z.string().min(1).max(20));
export const personSchema = z
  .object({ connectCode: connectCode.optional(), username: handle.optional() })
  .refine((value) => Boolean(value.connectCode) !== Boolean(value.username), "Send a username or a Connect ID");

const memberIds = z.array(objectId).min(1).max(99);
const groupName = trimmed(50).min(1);
const description = trimmed(200);
export const groupSchema = z.object({ name: groupName, description: description.default(""), memberIds });
export const groupUpdateSchema = z.object({ name: groupName, description }).partial();
export const membersSchema = z.object({ memberIds });
export const roleSchema = z.object({ role: z.enum(["admin", "member"]) });
export const settingsSchema = z.object({ muted: z.boolean(), archived: z.boolean(), pinned: z.boolean() }).partial();

const content = trimmed(4000).default("");
const size = z.number().int().min(1).max(20000);
export const messageSchema = z.object({
  content,
  contactId: objectId.optional(),
  replyTo: objectId.nullish().transform((value) => value ?? undefined),
  clientId: z.string().regex(/^[\w-]{8,64}$/).optional(),
  files: z
    .array(
      z.object({
        voice: z.boolean().optional(),
        width: size.optional(),
        height: size.optional(),
        duration: z.number().min(0).max(36000).optional(),
        waveform: z.array(z.number().int().min(0).max(100)).max(64).optional(),
      }),
    )
    .max(6)
    .default([]),
});
export const statusSchema = z.object({
  text: trimmed(500).default(""),
  style: z.enum(STATUS_STYLES).default("night"),
  width: size.optional(),
  height: size.optional(),
});
export const statusReplySchema = z.object({ content: trimmed(1000).min(1) });
export const statusAudienceSchema = z.object({ hiddenFrom: z.array(objectId).max(1000) });
export const editSchema = z.object({ content });
export const reactionSchema = z.object({
  emoji: z.string().max(16).regex(/^(?=.*[\p{Extended_Pictographic}\p{Regional_Indicator}])[^\p{L}<>&"']+$/u, "Not an emoji"),
});
export const forwardSchema = z.object({ conversationIds: z.array(objectId).min(1).max(10) });
export const deleteScopeSchema = z.object({ scope: z.enum(["me", "everyone"]) });

export const historySchema = z.object({ cursor: z.string().max(60).optional(), through: objectId.optional() });
export const searchSchema = z.object({ q: trimmed(100).min(1), conversationId: objectId.optional() });
export const mediaSchema = z.object({ kind: z.enum(["image", "voice", "file"]) });

export const typingSchema = z.object({ conversationId: objectId, typing: z.boolean() });
export const readSchema = z.object({ conversationId: objectId });

const callId = z.string().uuid();
export const callStartSchema = z.object({ conversationId: objectId, kind: z.enum(["voice", "video"]) });
export const callSchema = z.object({ callId });
/** What two browsers tell each other to connect. The server passes it on and keeps nothing. */
export const callSignalSchema = z.object({
  callId,
  description: z.object({ type: z.enum(["offer", "answer"]), sdp: z.string().max(48_000) }).optional(),
  candidates: z
    .array(
      z.object({
        candidate: z.string().max(1000),
        sdpMid: z.string().max(64).nullish(),
        sdpMLineIndex: z.number().int().min(0).max(64).nullish(),
        usernameFragment: z.string().max(256).nullish(),
      }),
    )
    .max(60)
    .optional(),
  media: z.object({ audio: z.boolean(), video: z.boolean() }).optional(),
});
