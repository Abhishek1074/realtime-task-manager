import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import Avatar from "../components/Avatar.jsx";

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", description: "" });
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.projects()
      .then(({ projects }) => setProjects(projects))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function create(e) {
    e.preventDefault();
    try {
      const { project } = await api.createProject(form);
      setProjects([{ ...project, taskCount: 0, doneCount: 0 }, ...projects]);
      setForm({ name: "", description: "" });
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="container">
      <div className="page-head">
        <h2>Your projects</h2>
        <button className="btn primary" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Cancel" : "New project"}
        </button>
      </div>

      {showForm && (
        <form className="card new-project" onSubmit={create}>
          <input
            placeholder="Project name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            autoFocus
          />
          <input
            placeholder="Short description (optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <button className="btn primary">Create</button>
        </form>
      )}

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && projects.length === 0 && (
        <p className="muted">No projects yet. Create one to get started.</p>
      )}

      <div className="project-grid">
        {projects.map((p) => {
          const pct = p.taskCount ? Math.round((p.doneCount / p.taskCount) * 100) : 0;
          return (
            <Link key={p._id} to={`/projects/${p._id}`} className="card project-card">
              <div className="project-top">
                <h3>{p.name}</h3>
                <span className={`badge role-${p.myRole}`}>{p.myRole}</span>
              </div>
              {p.description && <p className="muted small">{p.description}</p>}
              <div className="progress">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="project-bottom">
                <span className="muted small">
                  {p.doneCount}/{p.taskCount} done
                </span>
                <div className="avatars">
                  {p.members.slice(0, 4).map((m) => (
                    <Avatar key={m.user._id} user={m.user} size={24} />
                  ))}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
