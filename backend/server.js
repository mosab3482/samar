import "dotenv/config";
import http from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { assertConfigured } from "./config/env.js";
import { attachRealtime } from "./realtime/socket.js";
import { removeExpiredSandboxes } from "./services/demo.js";
import { reportMail } from "./services/mail.js";
import { removeExpiredStatuses } from "./services/statuses.js";
import { presence } from "./services/presence.js";
import connectDB from "./utils/db.js";
import { runMigrations } from "./utils/migrate.js";

const HOUR = 60 * 60 * 1000;

async function start() {
  assertConfigured();
  await connectDB();
  await runMigrations();
  await presence.start();

  const server = http.createServer(createApp());
  const io = attachRealtime(server);
  const port = Number(process.env.PORT ?? 4000);
  server.listen(port, () => console.log(`Samar API is listening on port ${port}`));

  void reportMail();

  const cleanUp = () =>
    Promise.all([removeExpiredSandboxes(), removeExpiredStatuses()]).catch((error) =>
      console.error("Could not clear old demos and statuses", error),
    );
  const cleaning = setInterval(cleanUp, HOUR);
  void cleanUp();

  const stop = async () => {
    clearInterval(cleaning);
    await io.close(); // closes the HTTP server too
    await presence.stop();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

start().catch((error) => {
  console.error(`Samar could not start: ${error.message}`);
  process.exit(1);
});
