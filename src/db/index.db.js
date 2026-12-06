import mongoose from "mongoose";

const connectDB = async () => {
  if (!process.env.MONGODB_URL) {
    throw new Error("MONGODB_URL is not configured");
  }

  await mongoose.connect(`${process.env.MONGODB_URL}/Actionote`);
  console.log("MongoDB connected");
};

export default connectDB;
