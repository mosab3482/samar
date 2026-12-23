import { createHmac } from "node:crypto";
import { env } from "../config/env.js";

const LIFETIME_SECONDS = 6 * 60 * 60;

/**
 * Where two browsers learn how to reach each other. STUN tells a browser its own public address. TURN
 * passes the call on when a direct path is impossible, and gets a password that stops working by itself.
 * Trial accounts need no sign-up and nobody answers their calls, so the relay is not offered to them.
 */
export function iceServers(user) {
  const servers = env.stunUrls.length ? [{ urls: env.stunUrls }] : [];
  if (!env.turnUrls.length || user.demo) return servers;
  if (env.turnSecret) {
    const username = `${Math.floor(Date.now() / 1000) + LIFETIME_SECONDS}:${user._id}`;
    const credential = createHmac("sha1", env.turnSecret).update(username).digest("base64");
    servers.push({ urls: env.turnUrls, username, credential });
  } else {
    servers.push({ urls: env.turnUrls, username: env.turnUsername, credential: env.turnPassword });
  }
  return servers;
}
