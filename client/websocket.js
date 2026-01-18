/**
 * WebSocket Client Manager
 * Handles real-time communication with the server
 */
class WebSocketManager {
    constructor() {
        this.socket = null;
        this.connected = false;
        this.roomId = null;
        this.userId = null;
        this.users = new Map();

        // Event callbacks
        this.onConnectionChange = null;
        this.onStateSync = null;
        this.onRemoteDraw = null;
        this.onRemoteCursor = null;
        this.onUserJoined = null;
        this.onUserLeft = null;
        this.onUndoApplied = null;
        this.onRedoApplied = null;
        this.onCanvasCleared = null;
    }

    /**
     * Connect to WebSocket server
     */
    connect() {
        this.socket = io({
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            reconnectionAttempts: Infinity
        });

        this.setupEventListeners();
    }

    /**
     * Setup Socket.io event listeners
     */
    setupEventListeners() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.connected = true;
            if (this.onConnectionChange) {
                this.onConnectionChange(true);
            }
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.connected = false;
            if (this.onConnectionChange) {
                this.onConnectionChange(false);
            }
        });

        this.socket.on('connect_error', (error) => {
            console.error('Connection error:', error);
            this.connected = false;
            if (this.onConnectionChange) {
                this.onConnectionChange(false);
            }
        });

        // Room events
        this.socket.on('state-sync', (data) => {
            console.log('Received state sync:', data);
            this.userId = data.yourId;

            // Update users list
            this.users.clear();
            data.users.forEach(user => {
                this.users.set(user.id, user);
            });

            if (this.onStateSync) {
                this.onStateSync(data);
            }
        });

        this.socket.on('user-joined', (user) => {
            console.log('User joined:', user);
            this.users.set(user.id, user);

            if (this.onUserJoined) {
                this.onUserJoined(user);
            }
        });

        this.socket.on('user-left', (data) => {
            console.log('User left:', data);
            this.users.delete(data.userId);

            if (this.onUserLeft) {
                this.onUserLeft(data);
            }
        });

        // Drawing events
        this.socket.on('remote-draw', (operation) => {
            if (this.onRemoteDraw) {
                this.onRemoteDraw(operation);
            }
        });

        this.socket.on('remote-cursor', (data) => {
            if (this.onRemoteCursor) {
                this.onRemoteCursor(data);
            }
        });

        // Undo/Redo events
        this.socket.on('undo-applied', (data) => {
            console.log('Undo applied:', data);
            if (this.onUndoApplied) {
                this.onUndoApplied(data);
            }
        });

        this.socket.on('redo-applied', (data) => {
            console.log('Redo applied:', data);
            if (this.onRedoApplied) {
                this.onRedoApplied(data);
            }
        });

        // Clear canvas event
        this.socket.on('canvas-cleared', () => {
            console.log('Canvas cleared');
            if (this.onCanvasCleared) {
                this.onCanvasCleared();
            }
        });
    }

    /**
     * Join a drawing room
     */
    joinRoom(roomId, userName) {
        this.roomId = roomId;
        this.socket.emit('join-room', { roomId, userName });
    }

    /**
     * Send drawing operation to server
     */
    sendDrawOperation(operation) {
        if (!this.connected) return;
        this.socket.emit('draw-operation', operation);
    }

    /**
     * Send cursor position to server
     */
    sendCursorMove(x, y) {
        if (!this.connected) return;

        // Throttle cursor updates
        if (!this.cursorThrottle) {
            this.cursorThrottle = true;
            this.socket.emit('cursor-move', { x, y });

            setTimeout(() => {
                this.cursorThrottle = false;
            }, 50); // Max 20 updates per second
        }
    }

    /**
     * Request undo
     */
    undo() {
        if (!this.connected) return;
        this.socket.emit('undo');
    }

    /**
     * Request redo
     */
    redo() {
        if (!this.connected) return;
        this.socket.emit('redo');
    }

    /**
     * Request clear canvas
     */
    clearCanvas() {
        if (!this.connected) return;
        this.socket.emit('clear-canvas');
    }

    /**
     * Get user by ID
     */
    getUser(userId) {
        return this.users.get(userId);
    }

    /**
     * Get all users
     */
    getAllUsers() {
        return Array.from(this.users.values());
    }

    /**
     * Check if connected
     */
    isConnected() {
        return this.connected;
    }

    /**
     * Disconnect from server
     */
    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
        }
    }
}

// Export for use in main.js
window.WebSocketManager = WebSocketManager;
