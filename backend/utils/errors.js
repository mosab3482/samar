export class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const badRequest = (code, message) => new HttpError(400, code, message);
export const forbidden = (code, message) => new HttpError(403, code, message);
export const notFound = (message = "Not found") => new HttpError(404, "NOT_FOUND", message);
