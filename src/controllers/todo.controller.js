import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import Todo from "../models/todo.models.js";
import MonthlyGoal from "../models/monthlyGoal.models.js";


const createNextRecurringInstance = async (task) => {
  const frequency = task.recurrence?.frequency;
  if (!frequency || frequency === "none" || task.recurrence?.nextRunAt) return;
  const nextDate = new Date(task.dueDate || task.scheduledStart || new Date());
  const interval = Math.max(1, Number(task.recurrence?.interval) || 1);
  if (frequency === "daily") nextDate.setDate(nextDate.getDate() + interval);
  if (frequency === "weekly") nextDate.setDate(nextDate.getDate() + 7 * interval);
  if (frequency === "monthly") nextDate.setMonth(nextDate.getMonth() + interval);
  const nextTask = await Todo.create({
    owner: task.owner, content: task.content, description: task.description,
    priority: task.priority, tags: task.tags, goalIds: task.goalIds, noteIds: task.noteIds,
    dueDate: nextDate, workflowStatus: "todo", status: false,
    recurrence: { frequency, interval, nextRunAt: null, seriesId: task.recurrence?.seriesId || task._id },
    subtasks: (task.subtasks || []).map((item) => ({ title: item.title, completed: false })),
  });
  if (task.goalIds?.length) await MonthlyGoal.updateMany({ _id: { $in: task.goalIds }, owner: task.owner }, { $addToSet: { taskIds: nextTask._id } });
  await Todo.updateOne({ _id: task._id }, { $set: { "recurrence.nextRunAt": nextDate } });
};

const addTodo = asyncHandler(async (req, res) => {
  const { content, priority, dueDate, scheduledStart, scheduledEnd, tags, description, goalIds, noteIds, workflowStatus, subtasks, recurrence } = req.body;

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
    workflowStatus: workflowStatus || "todo",
    subtasks: Array.isArray(subtasks) ? subtasks : [],
    recurrence: recurrence || { frequency: "none" },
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
      workflowStatus: status ? "done" : "todo",
      completedAt: status ? new Date() : null,
    },
    { new: true }
  );

  if (!updatedTodo) {
    throw new ApiError(404, "To-Do not found.");
  }
  if (status) await createNextRecurringInstance(updatedTodo);

  res
    .status(200)
    .json(new ApiResponse(200, updatedTodo, "To-Do status updated."));
});

const editTodo = asyncHandler(async (req, res) => {
  const { todoId } = req.params;
  const { content, priority, dueDate, scheduledStart, scheduledEnd, tags, description, status, goalIds, noteIds, workflowStatus, subtasks, recurrence, order } = req.body;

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
    workflowStatus,
    subtasks,
    recurrence,
    order,
  })) {
    if (value !== undefined) updates[key] = value;
  }

  if (status !== undefined) {
    updates.completedAt = status ? new Date() : null;
    updates.workflowStatus = status ? "done" : (workflowStatus || "todo");
  }
  if (workflowStatus !== undefined) {
    if (!["todo", "in_progress", "done"].includes(workflowStatus)) throw new ApiError(400, "Invalid workflow status.");
    updates.status = workflowStatus === "done";
    updates.completedAt = updates.status ? new Date() : null;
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
  if (updates.status === true || updates.workflowStatus === "done") await createNextRecurringInstance(updatedTodo);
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


const getAllTodos = asyncHandler(async (req, res) => {
  const todos = await Todo.find({ owner: req.user._id }).sort({ order: 1, updatedAt: -1 }).limit(500);
  res.status(200).json(new ApiResponse(200, todos, "Tasks retrieved."));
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


const searchWorkspace = asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (q.length < 2) return res.status(200).json(new ApiResponse(200, { tasks: [], notes: [], goals: [] }, "Enter at least two characters."));
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");
  const Note = (await import("../models/notes.models.js")).default;
  const [tasks, notes, goals] = await Promise.all([
    Todo.find({ owner: req.user._id, $or: [{ content: regex }, { description: regex }, { tags: regex }] }).sort({ updatedAt: -1 }).limit(8).select("content status workflowStatus priority dueDate"),
    Note.find({ owner: req.user._id, $or: [{ title: regex }, { content: regex }] }).sort({ updatedAt: -1 }).limit(8).select("title updatedAt"),
    MonthlyGoal.find({ owner: req.user._id, title: regex }).sort({ updatedAt: -1 }).limit(8).select("title status month"),
  ]);
  res.status(200).json(new ApiResponse(200, { tasks, notes, goals }, "Search results retrieved."));
});

const getProductivityAnalytics = asyncHandler(async (req, res) => {
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - 29);
  start.setHours(0, 0, 0, 0);
  const [total, completed, active, priority, pomodoro] = await Promise.all([
    Todo.countDocuments({ owner: req.user._id, createdAt: { $gte: start } }),
    Todo.countDocuments({ owner: req.user._id, status: true, updatedAt: { $gte: start } }),
    Todo.countDocuments({ owner: req.user._id, status: false }),
    Todo.aggregate([{ $match: { owner: req.user._id, status: false } }, { $group: { _id: "$priority", count: { $sum: 1 } } }]),
    (await import("../models/pomodoro.models.js")).default.find({ user: req.user._id, isCompleted: true, completedAt: { $gte: start } }).select("duration completedCycles"),
  ]);
  const focusMinutes = pomodoro.reduce((sum, session) => {
    const [m = 0, sec = 0] = String(session.duration || "25:00").split(":").map(Number);
    return sum + m + sec / 60;
  }, 0);
  res.status(200).json(new ApiResponse(200, {
    periodDays: 30, createdTasks: total, completedTasks: completed, activeTasks: active,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    focusMinutes: Math.round(focusMinutes),
    priorityBreakdown: priority.reduce((acc, row) => ({ ...acc, [row._id]: row.count }), {}),
  }, "Productivity analytics retrieved."));
});

export { addTodo, getTodosByDate, updateTodoStatus, editTodo, deleteTodo, getAgenda, getAllTodos, searchWorkspace, getProductivityAnalytics };