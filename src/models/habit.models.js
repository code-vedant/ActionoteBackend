import mongoose, { Schema } from "mongoose";

const HabitSchema = new Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: "", maxlength: 500 },
  color: { type: String, default: "#3b82f6" },
  frequency: { type: String, enum: ["daily", "weekly"], default: "daily" },
  targetPerWeek: { type: Number, min: 1, max: 7, default: 7 },
  archived: { type: Boolean, default: false },
  checkIns: [{ date: { type: String, required: true }, completedAt: { type: Date, default: Date.now } }],
}, { timestamps: true });

HabitSchema.index({ owner: 1, name: 1 }, { unique: true });
export default mongoose.model("Habit", HabitSchema);
