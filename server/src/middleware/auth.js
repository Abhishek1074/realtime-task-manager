import mongoose from "mongoose";
import User from "../models/User.js";
import Project from "../models/Project.js";
import { verifyToken } from "../utils/token.js";
import { HttpError } from "../utils/httpError.js";

export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, "Not authenticated"));

  try {
    const { sub } = verifyToken(token);
    const user = await User.findById(sub);
    if (!user) throw new Error();
    req.user = user;
    next();
  } catch {
    next(new HttpError(401, "Invalid or expired token"));
  }
}

const RANK = { viewer: 1, editor: 2, owner: 3 };

/**
 * Loads the project (from :projectId or req.projectId) and checks that the
 * current user has at least `minRole` on it.
 */
export const requireProjectRole = (minRole) => async (req, _res, next) => {
  try {
    const id = req.params.projectId ?? req.projectId;
    if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Project not found");

    const project = await Project.findById(id);
    if (!project) throw new HttpError(404, "Project not found");

    const role = project.roleOf(req.user._id);
    if (!role) throw new HttpError(404, "Project not found");
    if (RANK[role] < RANK[minRole]) throw new HttpError(403, `Requires ${minRole} access`);

    req.project = project;
    req.role = role;
    next();
  } catch (err) {
    next(err);
  }
};
