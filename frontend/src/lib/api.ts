import axios, { AxiosError } from "axios";
import { hasKey, t } from "../i18n";
import type { Attachment } from "../types";

/** Where live events connect when the site's own host passes on requests but not WebSockets. */
export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL ?? "").replace(/\/+$/, "");

/** Empty when requests go through the site's own domain. Older settings that end in /api still work. */
export const API_ORIGIN = SOCKET_URL
  ? ""
  : (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "").replace(/\/api$/, "");

export const api = axios.create({ baseURL: `${API_ORIGIN}/api`, withCredentials: true });

interface ApiError {
  code?: string;
  fields?: Record<string, string>;
}

/** An error that did not come from a normal request, with a code of the same kind. */
export class CodedError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export const errorOf = (error: unknown): ApiError & { status?: number } => {
  if (error instanceof CodedError) return { code: error.code };
  if (!(error instanceof AxiosError)) return { code: "UNKNOWN" };
  if (!error.response) return { code: "NETWORK" };
  const data = error.response.data as ApiError | undefined;
  return { ...(data && typeof data === "object" ? data : {}), status: error.response.status };
};

export function errorText(error: unknown): string {
  const key = `error.${errorOf(error).code}`;
  return t(hasKey(key) ? key : "error.UNKNOWN");
}

/** Addresses stored by the server are relative to the API. Others, from old accounts, are complete. */
export const mediaUrl = (path: string) => (path.startsWith("/") ? `${API_ORIGIN}${path}` : path);
export const fileUrl = (id: string, download = false) =>
  `${API_ORIGIN}/api/files/${id}${download ? "?download" : ""}`;

/** Where to load an attachment from. One that is still being sent is shown from this device. */
export const sourceOf = (attachment: Attachment) => attachment.localUrl ?? fileUrl(attachment.id);
