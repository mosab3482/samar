import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import requireAuth from "./middlewares/auth.js";
import { errorHandler, unknownRoute } from "./middlewares/errors.js";
import { originGuard } from "./middlewares/originGuard.js";
import { createLimits } from "./middlewares/rateLimits.js";
import authRoutes from "./routes/auth.js";
import conversationRoutes from "./routes/conversations.js";
import fileRoutes from "./routes/files.js";
import friendRoutes from "./routes/friends.js";
import messageRoutes from "./routes/messages.js";
import statusRoutes from "./routes/statuses.js";
import userRoutes from "./routes/users.js";
import { iceServers } from "./services/ice.js";
import { searchMessages } from "./services/messages.js";
import { presence } from "./services/presence.js";
import { searchSchema } from "./utils/schemas.js";

export function createApp({ rateLimits = true } = {}) {
  const app = express();
  const limits = createLimits(rateLimits);

  // Hosts such as Render put one proxy in front, and rate limits need the visitor's own address.
  app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 0));
  app.use(helmet());
  app.use(cors({ origin: env.allowedOrigins, credentials: true }));

  app.get("/api/health", (req, res) => {
    const database = mongoose.connection.readyState === 1;
    res.status(database ? 200 : 503).json({ ok: database, database, redis: presence.redisReady });
  });

  app.use("/api", limits.api, originGuard, cookieParser(), express.json({ limit: "64kb" }));
  app.use("/api/auth", authRoutes(limits));
  app.use("/api", requireAuth);
  app.use("/api/users", userRoutes(limits));
  app.use("/api/friends", friendRoutes(limits));
  app.use("/api/conversations", conversationRoutes(limits));
  app.use("/api/messages", messageRoutes(limits));
  app.use("/api/statuses", statusRoutes(limits));
  app.use("/api/files", fileRoutes);
  app.get("/api/calls/servers", (req, res) => {
    res.set("Cache-Control", "no-store").json({ iceServers: iceServers(req.user) });
  });
  app.get("/api/search", async (req, res) => {
    res.json({ messages: await searchMessages(req.user, searchSchema.parse(req.query)) });
  });

  app.use(unknownRoute);
  app.use(errorHandler);
  return app;
}
