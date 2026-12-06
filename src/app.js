import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ApiError } from "./utils/ApiError.js";

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigin =
        process.env.CORS_ORIGIN || "https://actionote-project.vercel.app";

      // Requests without Origin (e.g. server-to-server/health checks) are allowed.
      if (!origin || origin === allowedOrigin) {
        return callback(null, true);
      }

      return callback(new Error("Origin is not allowed by CORS"));
    },
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static("public"));
app.use(cookieParser());

import userRouter from "./routes/user.routes.js";
import drawRouter from "./routes/draw.routes.js";
import tagsRouter from "./routes/tags.routes.js";
import todoRouter from "./routes/todo.routes.js";
import notesRouter from "./routes/notes.routes.js";
import diaryRouter from "./routes/diary.routes.js";
import monthlyRouter from "./routes/monthlyGoal.routes.js";
import calendarRouter from "./routes/calendar.routes.js";
import pomodoroRouter from "./routes/pomodoro.routes.js";

app.get("/", (req, res) => {
  res.status(200).json({ message: "ActionNote API is running" });
});

app.use("/v1/user", userRouter);
app.use("/v1/draw", drawRouter);
app.use("/v1/tags", tagsRouter);
app.use("/v1/todo", todoRouter);
app.use("/v1/notes", notesRouter);
app.use("/v1/diary", diaryRouter);
app.use("/v1/monthly", monthlyRouter);
app.use("/v1/calendar", calendarRouter);
app.use("/v1/pomodoro", pomodoroRouter);

app.use((req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  const statusCode =
    err.statusCode ||
    err.status ||
    (err.name === "MulterError" || err.name === "SyntaxError" ? 400 : 500);
  const message =
    statusCode >= 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Something went wrong";

  if (statusCode >= 500) {
    console.error(err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    errors: err.errors || [],
  });
});

export { app };
