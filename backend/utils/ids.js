import mongoose from "mongoose";
import { notFound } from "./errors.js";

export const isId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

/** Turns a URL parameter into an ObjectId. A malformed id is simply something that does not exist. */
export function toId(value) {
  if (!isId(value)) throw notFound();
  return new mongoose.Types.ObjectId(value);
}

export const sameId = (a, b) => String(a) === String(b);

/** One key for a pair of people, whoever comes first. */
export const pairKey = (a, b) => [String(a), String(b)].sort().join("_");
