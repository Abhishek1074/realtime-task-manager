import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import Task, { STATUSES, PRIORITIES } from "../models/Task.js";
import { requireAuth, requireProjectRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { HttpError } from "../utils/httpError.js";
import { emitToProject } from "../socket/index.js";

const router = Router();
router.use(requireAuth);

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), "invalid id");

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assignee: objectId.nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
});

const moveSchema = z.object({
  taskId: objectId,
  status: z.enum(STATUSES),
  index: z.number().int().min(0),
});

const populate = (q) =>
  q.populate([
    { path: "assignee", select: "name email" },
    { path: "createdBy", select: "name email" },
  ]);

function checkAssignee(project, assignee) {
  if (assignee && !project.roleOf(assignee)) throw new HttpError(400, "Assignee is not a project member");
}

// load the task first so the role check can run against its project
async function loadTask(req, _res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.taskId)) throw new HttpError(404, "Task not found");
    const task = await Task.findById(req.params.taskId);
    if (!task) throw new HttpError(404, "Task not found");
    req.task = task;
    req.projectId = task.project;
    next();
  } catch (err) {
    next(err);
  }
}

router.get("/projects/:projectId/tasks", requireProjectRole("viewer"), async (req, res, next) => {
  try {
    const tasks = await populate(Task.find({ project: req.project._id }).sort({ status: 1, order: 1 }));
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

router.post("/projects/:projectId/tasks", requireProjectRole("editor"), validate(taskSchema), async (req, res, next) => {
  try {
    checkAssignee(req.project, req.body.assignee);
    const status = req.body.status ?? "todo";
    const last = await Task.findOne({ project: req.project._id, status }).sort({ order: -1 });

    const task = await Task.create({
      ...req.body,
      status,
      project: req.project._id,
      createdBy: req.user._id,
      order: last ? last.order + 1 : 0,
    });
    await populate(task);
    emitToProject(req.project._id, "task:created", task);
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

router.patch("/tasks/:taskId", loadTask, requireProjectRole("editor"), validate(taskSchema.partial()), async (req, res, next) => {
  try {
    checkAssignee(req.project, req.body.assignee);
    if (req.body.status && req.body.status !== req.task.status) {
      const last = await Task.findOne({ project: req.project._id, status: req.body.status }).sort({ order: -1 });
      req.task.order = last ? last.order + 1 : 0;
    }
    Object.assign(req.task, req.body);
    await req.task.save();
    await populate(req.task);
    emitToProject(req.project._id, "task:updated", req.task);
    res.json({ task: req.task });
  } catch (err) {
    next(err);
  }
});

router.delete("/tasks/:taskId", loadTask, requireProjectRole("editor"), async (req, res, next) => {
  try {
    await req.task.deleteOne();
    emitToProject(req.project._id, "task:deleted", { id: String(req.task._id) });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// drag & drop: move a task to `status` at position `index`, then renumber the column(s)
router.put("/projects/:projectId/tasks/move", requireProjectRole("editor"), validate(moveSchema), async (req, res, next) => {
  try {
    const { taskId, status, index } = req.body;
    const task = await Task.findOne({ _id: taskId, project: req.project._id });
    if (!task) throw new HttpError(404, "Task not found");

    const from = task.status;
    const target = await Task.find({ project: req.project._id, status, _id: { $ne: task._id } }).sort({ order: 1 });
    target.splice(Math.min(index, target.length), 0, task);
    task.status = status;

    const ops = target.map((t, i) => ({
      updateOne: { filter: { _id: t._id }, update: { order: i, status } },
    }));

    if (from !== status) {
      const source = await Task.find({ project: req.project._id, status: from, _id: { $ne: task._id } }).sort({ order: 1 });
      source.forEach((t, i) => ops.push({ updateOne: { filter: { _id: t._id }, update: { order: i } } }));
    }

    await Task.bulkWrite(ops);

    const tasks = await populate(Task.find({ project: req.project._id }).sort({ status: 1, order: 1 }));
    emitToProject(req.project._id, "tasks:reordered", tasks);
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

export default router;
