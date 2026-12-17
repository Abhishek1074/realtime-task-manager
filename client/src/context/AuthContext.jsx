import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "../api/client.js";
import { disconnectSocket } from "../api/socket.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (getToken()) {
      api.me()
        .then(({ user }) => setUser(user))
        .catch(() => setToken(null))
        .finally(() => setLoading(false));
    }
    const onLogout = () => setUser(null);
    window.addEventListener("auth:logout", onLogout);
    return () => window.removeEventListener("auth:logout", onLogout);
  }, []);

  const handleAuth = ({ user, token }) => {
    setToken(token);
    setUser(user);
  };

  const value = {
    user,
    loading,
    login: async (email, password) => handleAuth(await api.login({ email, password })),
    register: async (name, email, password) => handleAuth(await api.register({ name, email, password })),
    logout: () => {
      setToken(null);
      disconnectSocket();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
