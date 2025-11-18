const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

let waitingUser = null;
let onlineUsers = 0;

io.on("connection", (socket) => {
  console.log("connect:", socket.id);
  onlineUsers++;
  io.emit("onlineUsers", onlineUsers);

  socket.on("offer", (data) => { socket.to(data.roomId).emit("offer", data); });
  socket.on("answer", (data) => { socket.to(data.roomId).emit("answer", data); });
  socket.on("iceCandidate", (data) => { socket.to(data.roomId).emit("iceCandidate", data); });

  // findPartner accepts { profile }
  socket.on("findPartner", (data) => {
    // Save profile if provided
    socket.profile = (data && data.profile) ? data.profile : { nickname: "", age: "", gender: "any", country: null };

    if (waitingUser && waitingUser.id !== socket.id) {
      const roomId = "room-" + waitingUser.id + "-" + socket.id;
      socket.join(roomId);
      waitingUser.join(roomId);

      socket.partnerId = waitingUser.id;
      waitingUser.partnerId = socket.id;

      // forward partnerProfile to each client
      socket.emit("partnerFound", { roomId, partnerProfile: waitingUser.profile || null });
      waitingUser.emit("partnerFound", { roomId, partnerProfile: socket.profile || null });

      waitingUser = null;
    } else {
      waitingUser = socket;
      socket.emit("waiting");
    }
  });

  socket.on("message", ({ roomId, text }) => {
    io.to(roomId).emit("message", { from: socket.id, text });
  });

  socket.on("typing", ({ roomId }) => {
    socket.to(roomId).emit("typing");
  });

  socket.on("disconnectFromChat", ({ roomId }) => {
    socket.leave(roomId);
    if (socket.partnerId) {
      io.to(socket.partnerId).emit("partnerDisconnected");
      socket.partnerId = null;
    }
  });

  socket.on("reportUser", ({ roomId, reason }) => {
    console.log(`Report from ${socket.id} about room ${roomId}: ${reason}`);
    if (socket.partnerId) io.to(socket.partnerId).emit("partnerDisconnected");
  });

  socket.on("disconnect", () => {
    console.log("disconnect:", socket.id);
    onlineUsers--;
    io.emit("onlineUsers", onlineUsers);
    if (waitingUser && waitingUser.id === socket.id) waitingUser = null;
    if (socket.partnerId) io.to(socket.partnerId).emit("partnerDisconnected");
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=> console.log("Server live on http://localhost:" + PORT));
