import { Router } from "express";
import { findFile, openFile } from "../services/files.js";
import { canSeeFile } from "../services/messages.js";
import { canSeeStatusFile } from "../services/statuses.js";
import { HttpError, notFound } from "../utils/errors.js";
import { toId } from "../utils/ids.js";

const router = Router();

router.get("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const file = await findFile(id);
  const usage = file?.metadata?.usage;
  const isAvatar = usage === "avatar";
  const allowed = isAvatar || (await (usage === "status" ? canSeeStatusFile : canSeeFile)(req.user, id));
  if (!file || !allowed) throw notFound("File not found");

  const { mime = "application/octet-stream" } = file.metadata;
  const inline = /^(image|audio)\//.test(mime);
  if (!inline || req.query.download !== undefined) res.attachment(file.filename);
  res.set({
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": isAvatar ? "private, max-age=31536000, immutable" : "private, max-age=3600",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "cross-origin",
  });

  const ranges = req.range(file.length);
  if (ranges === -1) {
    res.set("Content-Range", `bytes */${file.length}`);
    throw new HttpError(416, "BAD_RANGE", "This part of the file does not exist");
  }
  const range = Array.isArray(ranges) && ranges.type === "bytes" && ranges.length === 1 ? ranges[0] : null;
  if (range) {
    res.status(206).set("Content-Range", `bytes ${range.start}-${range.end}/${file.length}`);
  }
  res.set("Content-Length", String(range ? range.end - range.start + 1 : file.length));

  const stream = openFile(id, range);
  stream.on("error", (error) => res.destroy(error));
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});

export default router;
