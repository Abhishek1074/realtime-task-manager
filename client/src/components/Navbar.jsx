import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Avatar from "./Avatar.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <Link to="/" className="logo">
        TaskFlow
      </Link>
      <div className="nav-right">
        <Avatar user={user} />
        <span className="nav-name">{user.name}</span>
        <button className="btn ghost sm" onClick={logout}>
          Log out
        </button>
      </div>
    </header>
  );
}
