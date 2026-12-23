import { Router } from "express";
import * as messages from "../services/messages.js";
import { deleteScopeSchema, editSchema, forwardSchema, reactionSchema } from "../utils/schemas.js";

export default function messageRoutes(limits) {
  const router = Router();

  router.patch("/:id", async (req, res) => {
    res.json({ message: await messages.editMessage(req.user, req.params.id, editSchema.parse(req.body).content) });
  });

  router.delete("/:id", async (req, res) => {
    const { scope } = deleteScopeSchema.parse(req.query);
    await (scope === "me" ? messages.deleteForMe : messages.deleteForEveryone)(req.user, req.params.id);
    res.json({ ok: true });
  });

  router.put("/:id/reaction", limits.send, async (req, res) => {
    res.json({ message: await messages.setReaction(req.user, req.params.id, reactionSchema.parse(req.body).emoji) });
  });

  router.delete("/:id/reaction", async (req, res) => {
    res.json({ message: await messages.setReaction(req.user, req.params.id, null) });
  });

  router.post("/:id/forward", limits.send, async (req, res) => {
    const { conversationIds } = forwardSchema.parse(req.body);
    res.status(201).json({ messages: await messages.forwardMessage(req.user, req.params.id, conversationIds) });
  });

  return router;
}
