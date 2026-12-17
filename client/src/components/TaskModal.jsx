import { useState } from "react";

const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export default function TaskModal({ task, members, canEdit, onSave, onDelete, onClose }) {
  const isNew = !task._id;
  const [form, setForm] = useState({
    title: task.title ?? "",
    description: task.description ?? "",
    status: task.status ?? "todo",
    priority: task.priority ?? "medium",
    assignee: task.assignee?._id ?? "",
    dueDate: toInputDate(task.dueDate),
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave({
        ...form,
        assignee: form.assignee || null,
        dueDate: form.dueDate || null,
      });
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="card modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="modal-head">
          <h3>{isNew ? "New task" : canEdit ? "Edit task" : "Task"}</h3>
          <button type="button" className="btn ghost sm" onClick={onClose}>
            Close
          </button>
        </div>

        <fieldset disabled={!canEdit || busy}>
          <label>
            Title
            <input value={form.title} onChange={set("title")} required autoFocus />
          </label>
          <label>
            Description
            <textarea rows={4} value={form.description} onChange={set("description")} />
          </label>

          <div className="row">
            <label>
              Status
              <select value={form.status} onChange={set("status")}>
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="review">Review</option>
                <option value="done">Done</option>
              </select>
            </label>
            <label>
              Priority
              <select value={form.priority} onChange={set("priority")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>

          <div className="row">
            <label>
              Assignee
              <select value={form.assignee} onChange={set("assignee")}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Due date
              <input type="date" value={form.dueDate} onChange={set("dueDate")} />
            </label>
          </div>
        </fieldset>

        {!isNew && task.createdBy && (
          <p className="muted small">
            Created by {task.createdBy.name} on {new Date(task.createdAt).toLocaleDateString()}
          </p>
        )}
        {error && <p className="error">{error}</p>}

        {canEdit && (
          <div className="modal-actions">
            {!isNew && (
              <button
                type="button"
                className="btn danger"
                onClick={async () => {
                  if (confirm("Delete this task?")) {
                    await onDelete();
                    onClose();
                  }
                }}
              >
                Delete
              </button>
            )}
            <button className="btn primary" disabled={busy}>
              {isNew ? "Create task" : "Save"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
