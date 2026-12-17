const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6"];

function colorFor(id = "") {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export default function Avatar({ user, size = 28, online }) {
  if (!user) return null;
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <span
      className={`avatar ${online ? "online" : ""}`}
      title={user.name}
      style={{ width: size, height: size, background: colorFor(user.id ?? user._id), fontSize: size * 0.4 }}
    >
      {initials}
    </span>
  );
}
