import mongoose, { Schema } from "mongoose";

const TodoSchema = new Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    status: {
      type: Boolean,
      default: false,
    },
    workflowStatus: {
      type: String,
      enum: ["todo", "in_progress", "done"],
      default: "todo",
    },
    order: { type: Number, default: 0 },
    subtasks: [{
      title: { type: String, required: true, trim: true },
      completed: { type: Boolean, default: false },
    }],
    recurrence: {
      frequency: { type: String, enum: ["none", "daily", "weekly", "monthly"], default: "none" },
      interval: { type: Number, default: 1, min: 1, max: 30 },
      nextRunAt: { type: Date, default: null },
      seriesId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    dueDate: { type: Date },
    scheduledStart: { type: Date },
    scheduledEnd: { type: Date },
    goalIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "MonthlyGoal" }],
    noteIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Note" }],
    tags: {
      type: [String],
      default: [],
    },
    completedAt: {
      type: Date,
    },
    description: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export default mongoose.model("Todo", TodoSchema);