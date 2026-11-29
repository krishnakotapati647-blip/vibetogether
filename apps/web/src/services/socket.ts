import { io, Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';

let socket: Socket | null = null;

export function getSocket(token?: string): Socket {
  if (socket && socket.connected) {
    return socket;
  }

  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('vt_token') : null);
  const serverUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  socket = io(serverUrl, {
    auth: {
      token: authToken,
    },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
