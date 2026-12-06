import MonthlyGoal from "../models/monthlyGoal.models.js";
import Todo from "../models/todo.models.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const addMonthlyGoal = asyncHandler(async (req, res) => {
  const { title, description, status, month, priority, tags, taskIds } = req.body;

  if (!title || !month) {
    throw new ApiError(400, "Title and month are required.");
  }

  if (taskIds?.length) { const count = await Todo.countDocuments({ _id: { $in: taskIds }, owner: req.user._id }); if (count !== new Set(taskIds.map(String)).size) throw new ApiError(400, "One or more linked tasks are invalid."); }

  const goal = await MonthlyGoal.create({
    owner: req.user._id,
    title,
    description,
    status,
    month,
    priority,
    tags,
    taskIds: taskIds || [],
  });

  if (taskIds?.length) await Todo.updateMany({ _id: { $in: taskIds }, owner: req.user._id }, { $addToSet: { goalIds: goal._id } });
  return res.status(201).json(new ApiResponse(201, goal, "Monthly goal added successfully."));
});

export const getGoalsByMonth = asyncHandler(async (req, res) => {
  const { month } = req.query;

  if (!month) {
    throw new ApiError(400, "Month query parameter is required.");
  }

  const goals = await MonthlyGoal.find({ owner: req.user._id, month }).lean();
  const enriched = await Promise.all(goals.map(async goal => {
    const tasks = goal.taskIds?.length ? await Todo.find({ _id: { $in: goal.taskIds }, owner: req.user._id }).select("status") : [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(task => task.status).length;
    return { ...goal, taskProgress: { total: totalTasks, completed: completedTasks, percentage: totalTasks ? Math.round(completedTasks / totalTasks * 100) : 0 } };
  }));

  return res.status(200).json(new ApiResponse(200, enriched, "Monthly goals retrieved successfully."));
});

export const updateMonthlyGoal = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const allowedFields = ["title", "description", "status", "month", "priority", "tags", "taskIds"];
  const updates = Object.fromEntries(
    Object.entries(req.body).filter(([key]) => allowedFields.includes(key))
  );

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "No valid fields provided for update.");
  }

  if (updates.taskIds) { const count = await Todo.countDocuments({ _id: { $in: updates.taskIds }, owner: req.user._id }); if (count !== new Set(updates.taskIds.map(String)).size) throw new ApiError(400, "One or more linked tasks are invalid."); }

  const goal = await MonthlyGoal.findOneAndUpdate(
    { _id: id, owner: req.user._id },
    updates,
    { new: true, runValidators: true }
  );

  if (!goal) {
    throw new ApiError(404, "Monthly goal not found.");
  }
  if (updates.taskIds) {
    await Todo.updateMany({ owner: req.user._id, goalIds: id }, { $pull: { goalIds: id } });
    await Todo.updateMany({ _id: { $in: updates.taskIds }, owner: req.user._id }, { $addToSet: { goalIds: id } });
  }

  return res.status(200).json(new ApiResponse(200, goal, "Monthly goal updated successfully."));
});

export const deleteMonthlyGoal = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const goal = await MonthlyGoal.findOneAndDelete({
    _id: id,
    owner: req.user._id,
  });

  if (!goal) {
    throw new ApiError(404, "Monthly goal not found.");
  }
  await Todo.updateMany({ owner: req.user._id, goalIds: id }, { $pull: { goalIds: id } });

  return res.status(200).json(new ApiResponse(200, {}, "Monthly goal deleted successfully."));
});
