import Avatar from "./Avatar.jsx";

function dueLabel(date) {
  if (!date) return null;
  const d = new Date(date);
  const days = Math.ceil((d - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const text = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { text, overdue: days < 0 };
}

export default function TaskCard({ task, provided, snapshot, onClick }) {
  const due = dueLabel(task.dueDate);

  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      className={`task-card ${snapshot.isDragging ? "dragging" : ""}`}
      onClick={onClick}
    >
      <div className="task-top">
        <span className={`priority p-${task.priority}`}>{task.priority}</span>
        {due && task.status !== "done" && <span className={`due ${due.overdue ? "overdue" : ""}`}>{due.text}</span>}
      </div>
      <p className="task-title">{task.title}</p>
      {task.assignee && (
        <div className="task-bottom">
          <Avatar user={task.assignee} size={22} />
          <span className="muted small">{task.assignee.name}</span>
        </div>
      )}
    </div>
  );
}
