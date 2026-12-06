import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import CalendarEvent from "../models/calendar.models.js";

const saveCalendarEvent = asyncHandler(async (req, res) => {
  const { title, description, startDate, endDate } = req.body;

  if (!title?.trim() || !description?.trim() || !startDate || !endDate) {
    throw new ApiError(400, "Title, description, start date, and end date are required.");
  }

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new ApiError(400, "A valid date range is required.");
  }

  const savedEvent = await CalendarEvent.create({
    title: title.trim(),
    description: description.trim(),
    startDate: start,
    endDate: end,
    userId: req.user._id,
  });

  return res.status(201).json(
    new ApiResponse(201, savedEvent, "Event saved successfully.")
  );
});

const getUserCalendarEvents = asyncHandler(async (req, res) => {
  const calendarEvents = await CalendarEvent.find({ userId: req.user._id }).sort({ startDate: 1 });

  res.status(200).json(new ApiResponse(200, calendarEvents, "Calendar events retrieved successfully."));
});

const editCalendarEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, description, startDate, endDate } = req.body;

  const updatedEvent = await CalendarEvent.findOneAndUpdate(
    { _id: id, userId: req.user._id },
    { title, description, startDate, endDate },
    { new: true, runValidators: true }
  );

  if (!updatedEvent) {
    throw new ApiError(404, "Event not found or you're not authorized to edit it.");
  }

  res.status(200).json(new ApiResponse(200, updatedEvent, "Event updated successfully."));
});

const deleteCalendarEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deletedEvent = await CalendarEvent.findOneAndDelete({ _id: id, userId: req.user._id });

  if (!deletedEvent) {
    throw new ApiError(404, "Event not found or you're not authorized to delete it.");
  }

  res.status(200).json(new ApiResponse(200, deletedEvent, "Event deleted successfully."));
});

export {
  saveCalendarEvent,
  getUserCalendarEvents,
  editCalendarEvent,
  deleteCalendarEvent,
};
