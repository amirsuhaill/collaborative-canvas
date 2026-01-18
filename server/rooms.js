const DrawingState = require('./drawing-state');

/**
 * Manages rooms for collaborative drawing sessions
 * Each room has its own drawing state and user list
 */
class RoomManager {
    constructor() {
        this.rooms = new Map(); // roomId -> Room object
    }

    /**
     * Get or create a room
     */
    getRoom(roomId) {
        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, {
                id: roomId,
                users: new Map(), // socketId -> user object
                drawingState: new DrawingState(),
                createdAt: Date.now()
            });
        }
        return this.rooms.get(roomId);
    }

    /**
     * Add a user to a room
     */
    addUser(roomId, socketId, userData) {
        const room = this.getRoom(roomId);
        room.users.set(socketId, {
            id: socketId,
            ...userData,
            joinedAt: Date.now()
        });
        return room;
    }

    /**
     * Remove a user from a room
     */
    removeUser(roomId, socketId) {
        const room = this.rooms.get(roomId);
        if (!room) return null;

        const user = room.users.get(socketId);
        room.users.delete(socketId);

        // Clean up empty rooms
        if (room.users.size === 0) {
            this.rooms.delete(roomId);
        }

        return user;
    }

    /**
     * Get all users in a room
     */
    getRoomUsers(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return [];

        return Array.from(room.users.values());
    }

    /**
     * Get user by socket ID
     */
    getUser(roomId, socketId) {
        const room = this.rooms.get(roomId);
        return room ? room.users.get(socketId) : null;
    }

    /**
     * Get drawing state for a room
     */
    getDrawingState(roomId) {
        const room = this.getRoom(roomId);
        return room.drawingState;
    }

    /**
     * Get room statistics
     */
    getRoomStats(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return null;

        return {
            id: roomId,
            userCount: room.users.size,
            operationCount: room.drawingState.operations.length,
            createdAt: room.createdAt
        };
    }

    /**
     * Get all active rooms
     */
    getAllRooms() {
        return Array.from(this.rooms.keys());
    }

    /**
     * Clean up old empty rooms (can be called periodically)
     */
    cleanup(maxAge = 24 * 60 * 60 * 1000) { // 24 hours default
        const now = Date.now();
        for (const [roomId, room] of this.rooms.entries()) {
            if (room.users.size === 0 && now - room.createdAt > maxAge) {
                this.rooms.delete(roomId);
            }
        }
    }
}

module.exports = RoomManager;
