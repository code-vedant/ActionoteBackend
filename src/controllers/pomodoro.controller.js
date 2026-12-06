import Pomodoro from "../models/pomodoro.models.js";
import Todo from "../models/todo.models.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const createPomodoro = asyncHandler(async (req, res) => {
  const { title, description, duration, shortBreak, longBreak, cycles, taskId } = req.body;

  if (!title?.trim()) {
    throw new ApiError(400, "Title is required");
  }

  if (taskId) {
    const task = await Todo.findOne({ _id: taskId, owner: req.user._id });
    if (!task) throw new ApiError(404, "Linked task not found.");
  }
  const pomodoro = await Pomodoro.create({
    task: taskId || null,
    user: req.user._id,
    title: title.trim(),
    description,
    duration,
    shortBreak,
    longBreak,
    cycles,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, pomodoro, "Pomodoro session created"));
});
