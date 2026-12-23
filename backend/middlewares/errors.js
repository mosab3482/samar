import multer from "multer";
import { ZodError } from "zod";
import { HttpError, notFound } from "../utils/errors.js";

export const unknownRoute = (req, res, next) => next(notFound());

function normalize(error) {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    const fields = {};
    for (const issue of error.issues) fields[issue.path[0] ?? "_"] ??= issue.message;
    return new HttpError(400, "VALIDATION", "Some fields are not valid", { fields });
  }
  if (error instanceof multer.MulterError) {
    return error.code === "LIMIT_FILE_SIZE"
      ? new HttpError(413, "FILE_TOO_LARGE", "Files can be up to 10 MB")
      : new HttpError(400, "BAD_UPLOAD", "This upload could not be read");
  }
  if (error.type === "entity.too.large") return new HttpError(413, "TOO_LARGE", "The request is too large");
  if (error.type === "entity.parse.failed") return new HttpError(400, "BAD_JSON", "The request is not valid JSON");
  return null;
}

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their four arguments
export function errorHandler(error, req, res, next) {
  const known = normalize(error);
  if (!known) console.error(`${req.method} ${req.path}`, error);
  if (res.headersSent) return res.destroy();
  const { status, code, message, extra } = known ?? { status: 500, code: "SERVER_ERROR", message: "Something went wrong" };
  res.status(status).json({ code, message, ...extra });
}
