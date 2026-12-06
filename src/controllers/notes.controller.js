import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import Note from "../models/notes.models.js";
import Todo from "../models/todo.models.js"; // Replace with the path to your Notes model

// Create a new note
const createNote = asyncHandler(async (req, res) => {
  const { title, content, tags, linkedTodo } = req.body;

  if (!title || !content) {
    throw new ApiError(400, "Title and content are required.");
  }

  if (linkedTodo && !(await Todo.exists({ _id: linkedTodo, owner: req.user._id }))) throw new ApiError(404, "Linked task not found.");

  const note = await Note.create({
    title,
    content,
    tags: tags || [],
    linkedTodo: linkedTodo || null,
    owner: req.user._id,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, note, "Note created successfully."));
});

// Update a note by ID
const updateNote = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  const { title, content, tags, linkedTodo } = req.body;

  const note = await Note.findById(noteId);

  if (!note) {
    throw new ApiError(404, "Note not found.");
  }

  if (!note.owner.equals(req.user._id)) {
    throw new ApiError(403, "You do not have permission to update this note.");
  }

  if (linkedTodo && !(await Todo.exists({ _id: linkedTodo, owner: req.user._id }))) throw new ApiError(404, "Linked task not found.");
  note.title = title || note.title;
  note.content = content || note.content;
  note.tags = tags !== undefined ? tags : note.tags;
  if (linkedTodo !== undefined) note.linkedTodo = linkedTodo || null;

  await note.save();

  return res
    .status(200)
    .json(new ApiResponse(200, note, "Note updated successfully."));
});

// Get a specific note by ID
const getNoteById = asyncHandler(async (req, res) => {
  const { noteId } = req.params;

  const note = await Note.findById(noteId);

  if (!note) {
    throw new ApiError(404, "Note not found.");
  }

  if (!note.owner.equals(req.user._id)) {
    throw new ApiError(403, "You do not have permission to view this note.");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, note, "Note retrieved successfully."));
});

// Delete a note by ID
const deleteNote = asyncHandler(async (req, res) => {
  const { noteId } = req.params;

  const note = await Note.findOneAndDelete({ _id: noteId, owner: req.user._id });

  if (!note) {
    throw new ApiError(404, "Note not found.");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Note deleted successfully."));
});

// Get all notes for a user, optionally filtering by tags
const getUserNotes = asyncHandler(async (req, res) => {
  const { tag } = req.query;  // Optional tag filter

  const filter = { owner: req.user._id };

  if (tag) {
    filter.tags = tag;  // Filter by tag if provided
  }

  const notes = await Note.find(filter).sort({ updatedAt: -1 });

  return res
    .status(200)
    .json(new ApiResponse(200, notes, "User notes retrieved successfully."));
});

export { createNote, getUserNotes, getNoteById, updateNote, deleteNote };
