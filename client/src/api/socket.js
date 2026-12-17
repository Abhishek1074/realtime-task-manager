import { io } from "socket.io-client";
import { getToken } from "./client.js";

let socket;

export function getSocket() {
  if (!socket) {
    socket = io({ auth: (cb) => cb({ token: getToken() }), autoConnect: false });
  }
  if (!socket.connected) socket.connect();
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
