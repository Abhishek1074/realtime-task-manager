import { Router } from "express";
import { z } from "zod";
import Project, { ROLES } from "../models/Project.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { requireAuth, requireProjectRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { HttpError } from "../utils/httpError.js";
import { emitToProject, removeUserFromProject } from "../socket/index.js";

const router = Router();
router.use(requireAuth);

const projectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional().default(""),
});

const memberSchema = z.object({
  email: z.email(),
  role: z.enum(["editor", "viewer"]).default("editor"),
});

const roleSchema = z.object({ role: z.enum(ROLES) });

const populateMembers = (q) => q.populate("members.user", "name email");

// list projects the user belongs to
router.get("/", async (req, res, next) => {
  try {
    const projects = await populateMembers(
      Project.find({ "members.user": req.user._id }).sort({ updatedAt: -1 })
    );
    const counts = await Task.aggregate([
      { $match: { project: { $in: projects.map((p) => p._id) } } },
      { $group: { _id: "$project", total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } } } },
    ]);
    const byId = Object.fromEntries(counts.map((c) => [String(c._id), c]));

    res.json({
      projects: projects.map((p) => ({
        ...p.toObject(),
        myRole: p.roleOf(req.user._id),
        taskCount: byId[p._id]?.total ?? 0,
        doneCount: byId[p._id]?.done ?? 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate(projectSchema), async (req, res, next) => {
  try {
    const project = await Project.create({
      ...req.body,
      members: [{ user: req.user._id, role: "owner" }],
    });
    await populateMembers(project);
    res.status(201).json({ project: { ...project.toObject(), myRole: "owner" } });
  } catch (err) {
    next(err);
  }
});

router.get("/:projectId", requireProjectRole("viewer"), async (req, res, next) => {
  try {
    await populateMembers(req.project);
    res.json({ project: { ...req.project.toObject(), myRole: req.role } });
  } catch (err) {
    next(err);
  }
});

router.patch("/:projectId", requireProjectRole("owner"), validate(projectSchema.partial()), async (req, res, next) => {
  try {
    Object.assign(req.project, req.body);
    await req.project.save();
    await populateMembers(req.project);
    emitToProject(req.project._id, "project:updated", req.project);
    res.json({ project: { ...req.project.toObject(), myRole: req.role } });
  } catch (err) {
    next(err);
  }
});

router.delete("/:projectId", requireProjectRole("owner"), async (req, res, next) => {
  try {
    await Task.deleteMany({ project: req.project._id });
    await req.project.deleteOne();
    emitToProject(req.project._id, "project:deleted", { projectId: String(req.project._id) });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --- members ---

router.post("/:projectId/members", requireProjectRole("owner"), validate(memberSchema), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() });
    if (!user) throw new HttpError(404, "No user with that email. Ask them to sign up first.");
    if (req.project.roleOf(user._id)) throw new HttpError(409, "User is already a member");

    req.project.members.push({ user: user._id, role: req.body.role });
    await req.project.save();
    await populateMembers(req.project);
    emitToProject(req.project._id, "members:updated", req.project.members);
    res.status(201).json({ members: req.project.members });
  } catch (err) {
    next(err);
  }
});

router.patch("/:projectId/members/:userId", requireProjectRole("owner"), validate(roleSchema), async (req, res, next) => {
  try {
    const member = req.project.members.find((m) => String(m.user) === req.params.userId);
    if (!member) throw new HttpError(404, "Member not found");

    const owners = req.project.members.filter((m) => m.role === "owner");
    if (member.role === "owner" && req.body.role !== "owner" && owners.length === 1) {
      throw new HttpError(400, "A project needs at least one owner");
    }

    member.role = req.body.role;
    await req.project.save();
    await populateMembers(req.project);
    emitToProject(req.project._id, "members:updated", req.project.members);
    res.json({ members: req.project.members });
  } catch (err) {
    next(err);
  }
});

// owners can remove anyone, everyone can remove themselves (leave)
router.delete("/:projectId/members/:userId", requireProjectRole("viewer"), async (req, res, next) => {
  try {
    const isSelf = req.params.userId === String(req.user._id);
    if (!isSelf && req.role !== "owner") throw new HttpError(403, "Only owners can remove members");

    const member = req.project.members.find((m) => String(m.user) === req.params.userId);
    if (!member) throw new HttpError(404, "Member not found");

    const owners = req.project.members.filter((m) => m.role === "owner");
    if (member.role === "owner" && owners.length === 1) {
      throw new HttpError(400, "Transfer ownership before leaving");
    }

    req.project.members = req.project.members.filter((m) => m !== member);
    await req.project.save();
    await Task.updateMany({ project: req.project._id, assignee: member.user }, { assignee: null });

    await populateMembers(req.project);
    emitToProject(req.project._id, "members:updated", req.project.members);
    await removeUserFromProject(req.project._id, req.params.userId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
