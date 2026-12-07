import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import Habit from "../models/habit.models.js";

const listHabits = asyncHandler(async (req, res) => {
  const habits = await Habit.find({ owner: req.user._id, archived: false }).sort({ createdAt: -1 });
  res.status(200).json(new ApiResponse(200, habits, "Habits retrieved."));
});

const createHabit = asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) throw new ApiError(400, "Habit name is required.");
  const habit = await Habit.create({
    owner: req.user._id, name,
    description: req.body.description || "",
    frequency: req.body.frequency === "weekly" ? "weekly" : "daily",
    targetPerWeek: Math.min(7, Math.max(1, Number(req.body.targetPerWeek) || 7)),
    color: req.body.color || "#3b82f6",
  });
  res.status(201).json(new ApiResponse(201, habit, "Habit created."));
});

const checkInHabit = asyncHandler(async (req, res) => {
  const date = String(req.body.date || new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "Invalid check-in date.");
  const habit = await Habit.findOne({ _id: req.params.habitId, owner: req.user._id });
  if (!habit) throw new ApiError(404, "Habit not found.");
  const existing = habit.checkIns.findIndex((item) => item.date === date);
  if (existing >= 0) habit.checkIns.splice(existing, 1);
  else habit.checkIns.push({ date, completedAt: new Date() });
  await habit.save();
  res.status(200).json(new ApiResponse(200, habit, existing >= 0 ? "Check-in removed." : "Habit checked in."));
});

const archiveHabit = asyncHandler(async (req, res) => {
  const habit = await Habit.findOneAndUpdate({ _id: req.params.habitId, owner: req.user._id }, { archived: true }, { new: true });
  if (!habit) throw new ApiError(404, "Habit not found.");
  res.status(200).json(new ApiResponse(200, habit, "Habit archived."));
});

export { listHabits, createHabit, checkInHabit, archiveHabit };
