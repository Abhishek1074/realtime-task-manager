import { useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "./Avatar.jsx";

export default function MembersPanel({ project, onlineIds, onClose, onLeft }) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [error, setError] = useState("");
  const isOwner = project.myRole === "owner";

  async function run(fn) {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    }
  }

  // member list itself is refreshed through the "members:updated" socket event
  const invite = (e) => {
    e.preventDefault();
    run(async () => {
      await api.addMember(project._id, { email, role });
      setEmail("");
    });
  };

  return (
    <aside className="side-panel">
      <div className="modal-head">
        <h3>Members</h3>
        <button className="btn ghost sm" onClick={onClose}>
          Close
        </button>
      </div>

      {isOwner && (
        <form className="invite" onSubmit={invite}>
          <input type="email" placeholder="teammate@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>
          <button className="btn primary sm">Add</button>
        </form>
      )}
      {error && <p className="error">{error}</p>}

      <ul className="member-list">
        {project.members.map(({ user: m, role: r }) => {
          const isMe = m._id === user.id;
          return (
            <li key={m._id}>
              <Avatar user={m} online={onlineIds.has(m._id)} />
              <div className="member-info">
                <span>
                  {m.name} {isMe && <span className="muted small">(you)</span>}
                </span>
                <span className="muted small">{m.email}</span>
              </div>
              {isOwner && !isMe ? (
                <select value={r} onChange={(e) => run(() => api.updateMember(project._id, m._id, e.target.value))}>
                  <option value="owner">Owner</option>
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
              ) : (
                <span className={`badge role-${r}`}>{r}</span>
              )}
              {(isOwner && !isMe) || (isMe && r !== "owner") ? (
                <button
                  className="btn ghost sm"
                  title={isMe ? "Leave project" : "Remove"}
                  onClick={() =>
                    run(async () => {
                      await api.removeMember(project._id, m._id);
                      if (isMe) onLeft();
                    })
                  }
                >
                  {isMe ? "Leave" : "Remove"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="muted small roles-help">
        <b>Owner</b> manages members and the project. <b>Editor</b> can create, edit and move tasks. <b>Viewer</b> has
        read-only access.
      </p>
    </aside>
  );
}
