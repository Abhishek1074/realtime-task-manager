import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { api } from "../api/client.js";
import { getSocket } from "../api/socket.js";
import { useAuth } from "../context/AuthContext.jsx";
import TaskCard from "../components/TaskCard.jsx";
import TaskModal from "../components/TaskModal.jsx";
import MembersPanel from "../components/MembersPanel.jsx";
import Avatar from "../components/Avatar.jsx";

const COLUMNS = [
  { id: "todo", title: "To do" },
  { id: "in_progress", title: "In progress" },
  { id: "review", title: "Review" },
  { id: "done", title: "Done" },
];

const byOrder = (a, b) => a.order - b.order;

export default function Board() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [online, setOnline] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);

  // initial load
  useEffect(() => {
    Promise.all([api.project(projectId), api.tasks(projectId)])
      .then(([p, t]) => {
        setProject(p.project);
        setTasks(t.tasks);
      })
      .catch((e) => setError(e.message));
  }, [projectId]);

  // live updates
  useEffect(() => {
    const socket = getSocket();
    const join = () => socket.emit("project:join", projectId);
    join();
    socket.on("connect", join); // rejoin after reconnect

    const upsert = (task) =>
      setTasks((prev) => (prev.some((t) => t._id === task._id) ? prev.map((t) => (t._id === task._id ? task : t)) : [...prev, task]));

    const handlers = {
      "task:created": upsert,
      "task:updated": upsert,
      "task:deleted": ({ id }) => setTasks((prev) => prev.filter((t) => t._id !== id)),
      "tasks:reordered": (all) => setTasks(all),
      presence: setOnline,
      "project:updated": (p) => setProject((prev) => ({ ...prev, ...p, myRole: prev.myRole })),
      "members:updated": (members) =>
        setProject((prev) => ({
          ...prev,
          members,
          myRole: members.find((m) => m.user._id === user.id)?.role ?? prev.myRole,
        })),
      "project:removed": () => navigate("/"),
      "project:deleted": () => navigate("/"),
    };

    for (const [e, fn] of Object.entries(handlers)) socket.on(e, fn);
    return () => {
      socket.emit("project:leave", projectId);
      socket.off("connect", join);
      for (const [e, fn] of Object.entries(handlers)) socket.off(e, fn);
    };
  }, [projectId, navigate, user.id]);

  const canEdit = project && project.myRole !== "viewer";
  const onlineIds = useMemo(() => new Set(online.map((u) => u.id)), [online]);

  const columns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = tasks.filter(
      (t) =>
        (!q || t.title.toLowerCase().includes(q)) &&
        (!onlyMine || t.assignee?._id === user.id)
    );
    return Object.fromEntries(COLUMNS.map((c) => [c.id, visible.filter((t) => t.status === c.id).sort(byOrder)]));
  }, [tasks, search, onlyMine, user.id]);

  const filtering = !!search.trim() || onlyMine;

  async function onDragEnd({ source, destination, draggableId }) {
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    // optimistic update: rebuild orders locally, server broadcast will confirm
    const prev = tasks;
    const moving = tasks.find((t) => t._id === draggableId);
    const target = tasks.filter((t) => t.status === destination.droppableId && t._id !== draggableId).sort(byOrder);
    target.splice(destination.index, 0, { ...moving, status: destination.droppableId });
    const reordered = new Map(target.map((t, i) => [t._id, { ...t, order: i }]));
    setTasks(tasks.map((t) => reordered.get(t._id) ?? t));

    try {
      await api.moveTask(projectId, { taskId: draggableId, status: destination.droppableId, index: destination.index });
    } catch (err) {
      setTasks(prev);
      setError(err.message);
    }
  }

  async function saveTask(data) {
    if (editing._id) await api.updateTask(editing._id, data);
    else await api.createTask(projectId, data);
  }

  async function deleteProject() {
    if (!confirm(`Delete "${project.name}" and all its tasks?`)) return;
    await api.deleteProject(projectId);
    navigate("/");
  }

  if (error && !project) return <div className="center error">{error}</div>;
  if (!project) return <div className="center muted">Loading board...</div>;

  return (
    <main className="board-page">
      <div className="board-head">
        <div>
          <h2>{project.name}</h2>
          {project.description && <p className="muted small">{project.description}</p>}
        </div>

        <div className="board-actions">
          <div className="avatars" title="Online now">
            {online.map((u) => (
              <Avatar key={u.id} user={u} online size={28} />
            ))}
          </div>
          <input className="search" placeholder="Search tasks" value={search} onChange={(e) => setSearch(e.target.value)} />
          <label className="check">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
            My tasks
          </label>
          <button className="btn ghost" onClick={() => setShowMembers(true)}>
            Members ({project.members.length})
          </button>
          {project.myRole === "owner" && (
            <button className="btn ghost danger-text" onClick={deleteProject}>
              Delete
            </button>
          )}
          {canEdit && (
            <button className="btn primary" onClick={() => setEditing({ status: "todo" })}>
              Add task
            </button>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!canEdit && <p className="notice">You have view-only access to this project.</p>}

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="board">
          {COLUMNS.map((col) => (
            <Droppable key={col.id} droppableId={col.id} isDropDisabled={!canEdit || filtering}>
              {(provided, snapshot) => (
                <section
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`column ${snapshot.isDraggingOver ? "over" : ""}`}
                >
                  <div className="column-head">
                    <span>{col.title}</span>
                    <span className="count">{columns[col.id].length}</span>
                  </div>

                  {columns[col.id].map((task, index) => (
                    <Draggable key={task._id} draggableId={task._id} index={index} isDragDisabled={!canEdit || filtering}>
                      {(provided, snapshot) => (
                        <TaskCard task={task} provided={provided} snapshot={snapshot} onClick={() => setEditing(task)} />
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}

                  {canEdit && (
                    <button className="add-inline" onClick={() => setEditing({ status: col.id })}>
                      + Add task
                    </button>
                  )}
                </section>
              )}
            </Droppable>
          ))}
        </div>
      </DragDropContext>
      {filtering && canEdit && <p className="muted small">Clear filters to drag tasks.</p>}

      {editing && (
        <TaskModal
          task={editing}
          members={project.members}
          canEdit={canEdit}
          onSave={saveTask}
          onDelete={() => api.deleteTask(editing._id)}
          onClose={() => setEditing(null)}
        />
      )}

      {showMembers && (
        <MembersPanel
          project={project}
          onlineIds={onlineIds}
          onClose={() => setShowMembers(false)}
          onLeft={() => navigate("/")}
        />
      )}
    </main>
  );
}
