import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";
import { CAST, minutesAgo, tellStory } from "../services/demoStory.js";
import connectDB from "./db.js";

// Sample people for local development. Everyone signs in with the same password.
const PASSWORD = "samar-demo";

async function seed() {
  if (process.env.NODE_ENV === "production") throw new Error("The sample data is for development only.");
  await connectDB();
  if (await User.exists({})) {
    if (!process.argv.includes("--reset")) {
      throw new Error("This database already has accounts. Run `npm run seed -- --reset` to erase everything first.");
    }
    await mongoose.connection.dropDatabase();
  }
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));

  const password = await bcrypt.hash(PASSWORD, 10);
  const people = {};
  for (const [i, [username, person]] of Object.entries(CAST).entries()) {
    people[username] = await User.create({
      ...person, username, password, email: `${username}@example.com`,
      connectCode: String(i + 1).repeat(6), lastSeenAt: minutesAgo(35),
    });
  }
  await tellStory(people);
  console.log(`Sample data is ready: ${Object.keys(CAST).join(", ")}. The password is in utils/seedData.js.`);
}

seed()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
