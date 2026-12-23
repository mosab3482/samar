import { Router } from "express";
import { messageFiles } from "../middlewares/upload.js";
import { answer, watchStatus } from "../services/demo.js";
import * as statuses from "../services/statuses.js";
import { badRequest } from "../utils/errors.js";
import { statusReplySchema, statusSchema } from "../utils/schemas.js";

const ok = (res) => res.json({ ok: true });

export default function statusRoutes(limits) {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json(await statuses.listStatuses(req.user));
  });

  router.post("/", limits.send, ...messageFiles, async (req, res) => {
    if ((req.files?.length ?? 0) > 1) throw badRequest("TOO_MANY_FILES", "A status holds one picture");
    const status = await statuses.postStatus(req.user, statusSchema.parse(req.body ?? {}), req.files?.[0]);
    res.status(201).json({ status });
    void watchStatus(req.user, status.id);
  });

  router.post("/:id/view", async (req, res) => {
    await statuses.viewStatus(req.user, req.params.id);
    ok(res);
  });

  router.get("/:id/viewers", async (req, res) => {
    res.json({ viewers: await statuses.listViewers(req.user, req.params.id) });
  });

  router.post("/:id/reply", limits.send, async (req, res) => {
    const { content } = statusReplySchema.parse(req.body);
    const { message, conversation } = await statuses.replyToStatus(req.user, req.params.id, content);
    res.status(201).json({ message });
    void answer(req.user, conversation);
  });

  router.delete("/:id", async (req, res) => {
    await statuses.deleteStatus(req.user, req.params.id);
    ok(res);
  });

  return router;
}
