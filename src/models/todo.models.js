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