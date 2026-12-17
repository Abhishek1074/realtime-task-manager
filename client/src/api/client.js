const TOKEN_KEY = "taskflow_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function request(method, url, body) {
  const token = getToken();
  const res = await fetch(`/api${url}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event("auth:logout"));
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  // auth
  register: (body) => request("POST", "/auth/register", body),
  login: (body) => request("POST", "/auth/login", body),
  me: () => request("GET", "/auth/me"),

  // projects
  projects: () => request("GET", "/projects"),
  project: (id) => request("GET", `/projects/${id}`),
  createProject: (body) => request("POST", "/projects", body),
  deleteProject: (id) => request("DELETE", `/projects/${id}`),
  addMember: (id, body) => request("POST", `/projects/${id}/members`, body),
  updateMember: (id, userId, role) => request("PATCH", `/projects/${id}/members/${userId}`, { role }),
  removeMember: (id, userId) => request("DELETE", `/projects/${id}/members/${userId}`),

  // tasks
  tasks: (projectId) => request("GET", `/projects/${projectId}/tasks`),
  createTask: (projectId, body) => request("POST", `/projects/${projectId}/tasks`, body),
  updateTask: (taskId, body) => request("PATCH", `/tasks/${taskId}`, body),
  deleteTask: (taskId) => request("DELETE", `/tasks/${taskId}`),
  moveTask: (projectId, body) => request("PUT", `/projects/${projectId}/tasks/move`, body),
};
