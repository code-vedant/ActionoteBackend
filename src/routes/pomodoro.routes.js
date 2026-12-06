import { Router } from "express";
import { createPomodoro } from "../controllers/pomodoro.controller.js";
import { verifyJWT } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post("/", verifyJWT, createPomodoro);

export default router;
