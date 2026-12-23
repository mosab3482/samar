import mongoose from "mongoose";

export default async function connectDB() {
  const url = process.env.MONGO_URL;
  if (!url) throw new Error("MONGO_URL is not set");
  await mongoose.connect(url, { serverSelectionTimeoutMS: 10_000 });
}
