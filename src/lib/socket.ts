import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    // Port 3000 since standard dev server runs on 3000
    // window.location.origin works well if served from same origin
    socket = io(window.location.origin, {
      transports: ['websocket'],
      autoConnect: false,
    });
  }
  return socket;
};

export const connectToRoom = (roomId: string, robotConfig?: any) => {
  const s = getSocket();
  s.connect();
  
  s.emit('joinRoom', roomId); // We adjusted server to just expect roomId for now
  
  return s;
};

export const sendOverrideDash = (roomId: string, overload: number) => {
  getSocket()?.emit('overrideDash', { roomId, overload });
};
