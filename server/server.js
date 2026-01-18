const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const RoomManager = require('./rooms');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const roomManager = new RoomManager();
const PORT = process.env.PORT || 3000;

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '../client')));

// Color palette for user assignment
const USER_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
    '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52B788'
];

let colorIndex = 0;

/**
 * Get next color from palette
 */
function getNextColor() {
    const color = USER_COLORS[colorIndex % USER_COLORS.length];
    colorIndex++;
    return color;
}

/**
 * Socket.io connection handler
 */
io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    let currentRoom = null;
    let currentUser = null;

    /**
     * User joins a room
     */
    socket.on('join-room', (data) => {
        const { roomId, userName } = data;
        currentRoom = roomId;

        // Join the socket.io room
        socket.join(roomId);

        // Create user object
        currentUser = {
            id: socket.id,
            name: userName || `User ${socket.id.substring(0, 4)}`,
            color: getNextColor()
        };

        // Add user to room
        roomManager.addUser(roomId, socket.id, currentUser);

        // Send current state to the new user
        const drawingState = roomManager.getDrawingState(roomId);
        socket.emit('state-sync', {
            operations: drawingState.getVisibleOperations(),
            users: roomManager.getRoomUsers(roomId),
            yourId: socket.id
        });

        // Notify others that a new user joined
        socket.to(roomId).emit('user-joined', currentUser);

        console.log(`User ${currentUser.name} joined room ${roomId}`);
    });

    /**
     * Handle drawing operations
     */
    socket.on('draw-operation', (operation) => {
        if (!currentRoom) return;

        const drawingState = roomManager.getDrawingState(currentRoom);

        // Add user info to operation
        const fullOperation = {
            ...operation,
            userId: socket.id,
            userName: currentUser?.name,
            userColor: currentUser?.color
        };

        // Add to drawing state
        const savedOp = drawingState.addOperation(fullOperation);

        // Broadcast to all users in room (including sender for confirmation)
        io.to(currentRoom).emit('remote-draw', savedOp);
    });

    /**
     * Handle cursor movement
     */
    socket.on('cursor-move', (data) => {
        if (!currentRoom) return;

        // Broadcast cursor position to others (not sender)
        socket.to(currentRoom).emit('remote-cursor', {
            userId: socket.id,
            userName: currentUser?.name,
            userColor: currentUser?.color,
            x: data.x,
            y: data.y
        });
    });

    /**
     * Handle undo request
     */
    socket.on('undo', () => {
        if (!currentRoom) return;

        const drawingState = roomManager.getDrawingState(currentRoom);
        const undoneOp = drawingState.undo();

        if (undoneOp) {
            // Broadcast undo to all users
            io.to(currentRoom).emit('undo-applied', {
                operationId: undoneOp.id,
                canUndo: drawingState.canUndo(),
                canRedo: drawingState.canRedo()
            });
        }
    });

    /**
     * Handle redo request
     */
    socket.on('redo', () => {
        if (!currentRoom) return;

        const drawingState = roomManager.getDrawingState(currentRoom);
        const redoneOp = drawingState.redo();

        if (redoneOp) {
            // Broadcast redo to all users with the operation data
            io.to(currentRoom).emit('redo-applied', {
                operationId: redoneOp.id,
                operation: redoneOp,  // Include the full operation
                canUndo: drawingState.canUndo(),
                canRedo: drawingState.canRedo()
            });
        }
    });

    /**
     * Handle clear canvas request
     */
    socket.on('clear-canvas', () => {
        if (!currentRoom) return;

        const drawingState = roomManager.getDrawingState(currentRoom);
        drawingState.clear();

        // Broadcast clear to all users
        io.to(currentRoom).emit('canvas-cleared');
    });

    /**
     * Handle disconnection
     */
    socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.id}`);

        if (currentRoom) {
            const user = roomManager.removeUser(currentRoom, socket.id);

            if (user) {
                // Notify others that user left
                socket.to(currentRoom).emit('user-left', {
                    userId: socket.id,
                    userName: user.name
                });
            }
        }
    });
});

// Periodic cleanup of old empty rooms (every hour)
setInterval(() => {
    roomManager.cleanup();
}, 60 * 60 * 1000);

// Start server
server.listen(PORT, () => {
    console.log(`🎨 Collaborative Canvas Server running on http://localhost:${PORT}`);
    console.log(`📡 WebSocket server ready for connections`);
});
