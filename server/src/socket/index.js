import { Server } from "socket.io";
import mongoose from "mongoose";
import User from "../models/User.js";
import Project from "../models/Project.js";
import { verifyToken } from "../utils/token.js";
import { config } from "../config.js";

let io;

// projectId -> Map<userId, { user, sockets: Set<socketId> }>
const presence = new Map();

const room = (projectId) => `project:${projectId}`;

function onlineUsers(projectId) {
  const users = presence.get(String(projectId));
  return users ? [...users.values()].map((u) => u.user) : [];
}

function leaveProject(socket, projectId) {
  const users = presence.get(projectId);
  const entry = users?.get(socket.data.userId);
  if (!entry) return;

  entry.sockets.delete(socket.id);
  if (entry.sockets.size === 0) users.delete(socket.data.userId);
  if (users.size === 0) presence.delete(projectId);

  socket.leave(room(projectId));
  io.to(room(projectId)).emit("presence", onlineUsers(projectId));
}

export function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: config.clientOrigin } });

  // authenticate every connection with the same JWT used by the REST api
  io.use(async (socket, next) => {
    try {
      const { sub } = verifyToken(socket.handshake.auth?.token);
      const user = await User.findById(sub);
      if (!user) throw new Error("user not found");
      socket.data.userId = String(user._id);
      socket.data.user = user.toJSON();
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("project:join", async (projectId, ack) => {
      try {
        if (!mongoose.isValidObjectId(projectId)) throw new Error("bad id");
        const project = await Project.findById(projectId);
        if (!project?.roleOf(socket.data.userId)) throw new Error("no access");

        projectId = String(projectId);
        socket.join(room(projectId));
        socket.data.projects = new Set([...(socket.data.projects ?? []), projectId]);

        if (!presence.has(projectId)) presence.set(projectId, new Map());
        const users = presence.get(projectId);
        if (!users.has(socket.data.userId)) {
          users.set(socket.data.userId, { user: socket.data.user, sockets: new Set() });
        }
        users.get(socket.data.userId).sockets.add(socket.id);

        io.to(room(projectId)).emit("presence", onlineUsers(projectId));
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("project:leave", (projectId) => {
      leaveProject(socket, String(projectId));
      socket.data.projects?.delete(String(projectId));
    });

    socket.on("disconnect", () => {
      for (const projectId of socket.data.projects ?? []) leaveProject(socket, projectId);
    });
  });

  return io;
}

/** Broadcast an event to everyone viewing a project. */
export function emitToProject(projectId, event, payload) {
  io?.to(room(String(projectId))).emit(event, payload);
}

/** Kick a removed member's sockets out of the project room. */
export async function removeUserFromProject(projectId, userId) {
  if (!io) return;
  const sockets = await io.in(room(String(projectId))).fetchSockets();
  for (const s of sockets) {
    if (s.data.userId === String(userId)) {
      s.leave(room(String(projectId)));
      s.emit("project:removed", { projectId: String(projectId) });
    }
  }
}
