import mongoose from "mongoose";

export const ConnectToDB = async () => {
  const connection = await mongoose.connect(process.env.MONGO_URL);
  console.log("MongoDB connected successfully.");
  return connection;
}
