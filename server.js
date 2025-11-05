// server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { v4: uuidv4 } = require("uuid");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// socket.io configured to accept connections from any origin (dev)
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// In-memory rooms { roomId: { socketId: name, ... } }
const rooms = {};

app.post("/create-room", (req, res) => {
  const roomId = uuidv4();
  rooms[roomId] = {};
  res.json({ roomId });
});

// helpful endpoint to see rooms (dev only)
app.get("/rooms", (req, res) => res.json(rooms));

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("join-room", ({ roomId, name }) => {
    if (!roomId) return;
    socket.join(roomId);
    rooms[roomId] = rooms[roomId] || {};
    rooms[roomId][socket.id] = name || "Guest";

    // send latest participants map to everyone in room
    io.to(roomId).emit("participants", rooms[roomId]);

    // tell others to prepare for incoming peer (initiator = true on existing peers)
    socket.to(roomId).emit("new-peer", { socketId: socket.id, name: rooms[roomId][socket.id] });

    console.log(`${name || "Guest"} joined room ${roomId}`);
  });

  socket.on("signal", ({ to, from, data }) => {
    if (!to) return;
    io.to(to).emit("signal", { from, data });
  });

  socket.on("leave-room", ({ roomId }) => {
    if (!roomId) return;
    socket.leave(roomId);
    if (rooms[roomId] && rooms[roomId][socket.id]) {
      delete rooms[roomId][socket.id];
      io.to(roomId).emit("participants", rooms[roomId]);
    }
  });

  socket.on("disconnect", () => {
    // clean up from all rooms
    for (const roomId in rooms) {
      if (rooms[roomId][socket.id]) {
        const name = rooms[roomId][socket.id];
        delete rooms[roomId][socket.id];
        io.to(roomId).emit("participants", rooms[roomId]);
        console.log(`${name} disconnected from room ${roomId}`);
      }
    }
  });
});

// use 0.0.0.0 so server is reachable from LAN
const PORT = process.env.PORT || 4000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Signaling server listening on http://0.0.0.0:${PORT}`);
  console.log(`Accessible from LAN at http://<YOUR_MACHINE_IP>:${PORT}`);
});
