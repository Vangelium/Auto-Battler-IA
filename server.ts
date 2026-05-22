import express from "express";
import { createServer as createViteServer } from "vite";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import fs from "fs";

async function startServer() {
  const app = express();
  const PORT = 3001;
  const httpServer = createServer(app);
  
  // Setup Socket.io
  const io = new Server(httpServer, {
    cors: { origin: "*" }
  });

  const ROOMS = new Map<string, { players: string[]; socketToPlayerId: Map<string, string>; matchState: string }>();

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);
    
    socket.on('joinRoom', (roomId) => {
      socket.join(roomId);
      if (!ROOMS.has(roomId)) {
        ROOMS.set(roomId, { players: [], socketToPlayerId: new Map(), matchState: 'waiting' });
      }
      
      const room = ROOMS.get(roomId)!;
      if (!room.players.includes(socket.id)) {
        room.players.push(socket.id);
        const playerId = room.players.length === 1 ? 'player_1' : `enemy_${room.players.length - 1}`;
        room.socketToPlayerId.set(socket.id, playerId);
      }
      
      io.to(roomId).emit('playerJoined', socket.id);
      console.log(`Player ${socket.id} joined room ${roomId}`);
    });

    socket.on('overrideDash', (payload: any) => {
      const { roomId, overload } = typeof payload === 'string' ? { roomId: payload, overload: 100 } : payload;
      const room = ROOMS.get(roomId);
      if (room) {
        const playerId = room.socketToPlayerId.get(socket.id);
        if (playerId) {
          if (overload >= 100) {
            io.to(roomId).emit('playerDashed', playerId);
          } else {
            console.log(`[Validation failed] Player ${playerId} tried to dash with overload ${overload}`);
          }
        }
      }
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected:', socket.id);
      ROOMS.forEach((room, roomId) => {
        room.players = room.players.filter(p => p !== socket.id);
        if (room.players.length === 0) {
          ROOMS.delete(roomId);
        }
      });
    });
  });

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  const distPath = path.join(process.cwd(), 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const shouldServeDist = process.env.NODE_ENV === "production" && fs.existsSync(distIndexPath);

  // Vite middleware for development, or as a safe fallback when dist is missing.
  if (!shouldServeDist) {
    const vite = await createViteServer({
      configFile: path.join(process.cwd(), 'vite.config.mjs'),
      configLoader: 'native',
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
