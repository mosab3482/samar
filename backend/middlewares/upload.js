import multer from "multer";
import { MAX_FILE_BYTES, MAX_FILES } from "../services/files.js";
import { badRequest } from "../utils/errors.js";

const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: "utf8", // file names in Arabic arrive intact
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES, fields: 2, fieldSize: 64 * 1024 },
});

/** With files, a request is multipart and its JSON travels in the "payload" field. */
export const messageFiles = [
  upload.array("files", MAX_FILES),
  (req, res, next) => {
    if (req.is("multipart/form-data")) {
      try {
        req.body = JSON.parse(req.body?.payload ?? "{}");
      } catch {
        return next(badRequest("BAD_JSON", "The payload is not valid JSON"));
      }
    }
    next();
  },
];

export const avatarFile = upload.single("avatar");
