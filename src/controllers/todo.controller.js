import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import Todo from "../models/todo.models.js";
import MonthlyGoal from "../models/monthlyGoal.models.js";

const addTodo = asyncHandler(async (req, res) => {
  const { content, priority, dueDate, scheduledStart, scheduledEnd, tags, description, goalIds, noteIds } = req.body;

  if (!content || content.trim() === "") {
    throw new ApiError(400, "Content is required to create a To-Do.");
  }

  if (scheduledStart && scheduledEnd && new Date(scheduledEnd) < new Date(scheduledStart)) throw new ApiError(400, "Scheduled end must be after start.");
  if (goalIds?.length) { const count = await MonthlyGoal.countDocuments({ _id: { $in: goalIds }, owner: req.user._id }); if (count !== new Set(goalIds.map(String)).size) throw new ApiError(400, "One or more linked goals are invalid."); }
  const todo = await Todo.create({
    owner: req.user._id,
    content,
    priority,
    dueDate,
    scheduledStart,
    scheduledEnd,
    goalIds: goalIds || [],
    noteIds: noteIds || [],
    tags,
    description,
    status: false,
  });

  if (goalIds?.length) await MonthlyGoal.updateMany({ _id: { $in: goalIds }, owner: req.user._id }, { $addToSet: { taskIds: todo._id } });

  res
    .status(201)
    .json(new ApiResponse(201, todo, "To-Do created successfully."));
});

const getTodosByDate = asyncHandler(async (req, res) => {
  const { date } = req.query;

  if (!date) {
    throw new ApiError(400, "Date query parameter is required.");
  }

  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const todos = await Todo.find({
    owner: req.user._id,
    dueDate: { $gte: startOfDay, $lte: endOfDay },
  }).sort({ dueDate: 1 });

  const groupedTodos = todos.reduce((grouped, todo) => {
    const todoDate = todo.dueDate.toISOString().split('T')[0];
    if (!grouped[todoDate]) {
      grouped[todoDate] = [];
    }
    grouped[todoDate].push(todo);
    return grouped;
  }, {});

  res.status(200).json(new ApiResponse(200, groupedTodos, "To-Dos retrieved successfully."));
});

const updateTodoStatus = asyncHandler(async (req, res) => {
  const { todoId } = req.params;
  const { status } = req.body;

  if (typeof status !== "boolean") {
    throw new ApiError(400, "Invalid status provided. Expected a boolean.");
  }

  const updatedTodo = await Todo.findOneAndUpdate(
    { _id: todoId, owner: req.user._id },
    {
      status,
      completedAt: status ? new Date() : null,
    },
    { new: true }
  );

  if (!updatedTodo) {
    throw new ApiError(404, "To-Do not found.");
  }

  res
    .status(200)
    .json(new ApiResponse(200, updatedTodo, "To-Do status updated."));
});

const editTodo = asyncHandler(async (req, res) => {
  const { todoId } = req.params;
  const { content, priority, dueDate, scheduledStart, scheduledEnd, tags, description, status, goalIds, noteIds } = req.body;

  if (status !== undefined && typeof status !== "boolean") {
    throw new ApiError(400, "Invalid status provided. Expected a boolean.");
  }

  const updates = {};
  for (const [key, value] of Object.entries({
    content,
    priority,
    dueDate,
    scheduledStart,
    scheduledEnd,
    tags,
    description,
    status,
    goalIds,
    noteIds,
  })) {
    if (value !== undefined) updates[key] = value;
  }

  if (status !== undefined) {
    updates.completedAt = status ? new Date() : null;
  }

  if (updates.scheduledStart && updates.scheduledEnd && new Date(updates.scheduledEnd) < new Date(updates.scheduledStart)) throw new ApiError(400, "Scheduled end must be after start.");
  if (updates.goalIds) { const count = await MonthlyGoal.countDocuments({ _id: { $in: updates.goalIds }, owner: req.user._id }); if (count !== new Set(updates.goalIds.map(String)).size) throw new ApiError(400, "One or more linked goals are invalid."); }

  const updatedTodo = await Todo.findOneAndUpdate(
    { _id: todoId, owner: req.user._id },
    updates,
    { new: true, runValidators: true }
  );

  if (!updatedTodo) {
    throw new ApiError(404, "To-Do not found.");
  }
  if (updates.goalIds) {
    await MonthlyGoal.updateMany({ owner: req.user._id, taskIds: todoId }, { $pull: { taskIds: todoId } });
    await MonthlyGoal.updateMany({ _id: { $in: updates.goalIds }, owner: req.user._id }, { $addToSet: { taskIds: todoId } });
  }

  res
    .status(200)
    .json(new ApiResponse(200, updatedTodo, "To-Do updated successfully."));
});

const deleteTodo = asyncHandler(async (req, res) => {
  const { todoId } = req.params;

  const deletedTodo = await Todo.findOneAndDelete({
    _id: todoId,
    owner: req.user._id,
  });

  if (!deletedTodo) {
    throw new ApiError(404, "To-Do not found.");
  }
  await MonthlyGoal.updateMany({ owner: req.user._id, taskIds: todoId }, { $pull: { taskIds: todoId } });

  res
    .status(200)
    .json(new ApiResponse(200, deletedTodo, "To-Do deleted successfully."));
});

const getAgenda = asyncHandler(async (req, res) => {
  const { start, end } = req.query;
  const range = {};
  if (start || end) {
    range.$or = [
      { scheduledStart: { ...(start ? { $gte: new Date(start) } : {}), ...(end ? { $lte: new Date(end) } : {}) } },
      { dueDate: { ...(start ? { $gte: new Date(start) } : {}), ...(end ? { $lte: new Date(end) } : {}) } },
    ];
  }
  const [tasks, events] = await Promise.all([
    Todo.find({ owner: req.user._id, ...range }).sort({ scheduledStart: 1, dueDate: 1 }),
    (await import("../models/calendar.models.js")).default.find({ userId: req.user._id, ...(start || end ? { startDate: { ...(start ? { $gte: new Date(start) } : {}), ...(end ? { $lte: new Date(end) } : {}) } } : {}) }).sort({ startDate: 1 }),
  ]);
  res.status(200).json(new ApiResponse(200, {
    items: [
      ...tasks.map(task => ({ ...task.toObject(), id: task._id, type: "task", title: task.content, startDate: task.scheduledStart || task.dueDate, endDate: task.scheduledEnd || task.scheduledStart || task.dueDate })),
      ...events.map(event => ({ ...event.toObject(), id: event._id, type: "event" }))
    ].filter(item => item.startDate).sort((a,b) => new Date(a.startDate)-new Date(b.startDate))
  }, "Agenda retrieved successfully."));
});

export { addTodo, getTodosByDate, updateTodoStatus, editTodo, deleteTodo, getAgenda };