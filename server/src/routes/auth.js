import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import User from "../models/User.js";
import { signToken } from "../utils/token.js";
import { HttpError } from "../utils/httpError.js";
import { validate } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 });

const registerSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.email(),
  password: z.string().min(6).max(100),
});

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

router.post("/register", limiter, validate(registerSchema), async (req, res, next) => {
  try {
    const exists = await User.exists({ email: req.body.email.toLowerCase() });
    if (exists) throw new HttpError(409, "Email already registered");

    const user = await User.create(req.body);
    res.status(201).json({ user, token: signToken(user._id) });
  } catch (err) {
    next(err);
  }
});

router.post("/login", limiter, validate(loginSchema), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() }).select("+password");
    if (!user || !(await user.comparePassword(req.body.password))) {
      throw new HttpError(401, "Invalid email or password");
    }
    res.json({ user, token: signToken(user._id) });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

export default router;
