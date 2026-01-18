/**
 * Main Application Controller
 * Coordinates canvas, websocket, and UI interactions
 */

// Global state
let canvasEngine;
let wsManager;
let currentOperations = [];
let remoteCursors = new Map();

/**
 * Initialize the application
 */
function init() {
    // Get URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const roomIdParam = urlParams.get('room');

    // Show room modal
    showRoomModal(roomIdParam);
}

/**
 * Show room join modal
 */
function showRoomModal(defaultRoomId) {
    const modal = document.getElementById('room-modal');
    const roomInput = document.getElementById('room-id');
    const nameInput = document.getElementById('user-name');
    const joinBtn = document.getElementById('join-btn');

    if (defaultRoomId) {
        roomInput.value = defaultRoomId;
    }

    // Focus name input
    nameInput.focus();

    // Handle join button
    joinBtn.addEventListener('click', () => {
        const userName = nameInput.value.trim() || 'Anonymous';
        const roomId = roomInput.value.trim() || 'default';

        modal.classList.add('hidden');
        startApplication(roomId, userName);
    });

    // Allow Enter key to join
    nameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') joinBtn.click();
    });

    roomInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') joinBtn.click();
    });
}

/**
 * Start the main application
 */
function startApplication(roomId, userName) {
    // Initialize canvas
    const canvas = document.getElementById('canvas');
    canvasEngine = new CanvasEngine(canvas);

    // Initialize WebSocket
    wsManager = new WebSocketManager();
    wsManager.connect();

    // Setup canvas callbacks
    setupCanvasCallbacks();

    // Setup WebSocket callbacks
    setupWebSocketCallbacks();

    // Setup UI event listeners
    setupUIListeners();

    // Join room
    wsManager.joinRoom(roomId, userName);

    // Update URL
    const newUrl = `${window.location.pathname}?room=${roomId}`;
    window.history.pushState({}, '', newUrl);
}

/**
 * Setup canvas event callbacks
 */
function setupCanvasCallbacks() {
    // Drawing events
    canvasEngine.onDrawStart = (data) => {
        // Local drawing starts - no need to send yet
    };

    canvasEngine.onDrawMove = (data) => {
        // Throttled drawing updates - no need to send individual points
    };

    canvasEngine.onDrawEnd = (data) => {
        // Send complete operation when drawing ends
        wsManager.sendDrawOperation({
            type: 'draw',
            tool: data.tool,
            color: data.color,
            width: data.width,
            points: data.points
        });
    };

    canvasEngine.onCursorMove = (point) => {
        // Send cursor position for remote tracking
        wsManager.sendCursorMove(point.x, point.y);
    };
}

/**
 * Setup WebSocket event callbacks
 */
function setupWebSocketCallbacks() {
    // Connection status
    wsManager.onConnectionChange = (connected) => {
        updateConnectionStatus(connected);
    };

    // Initial state sync
    wsManager.onStateSync = (data) => {
        currentOperations = data.operations;
        canvasEngine.setOperations(currentOperations);
        updateUserList(data.users);
    };

    // Remote drawing
    wsManager.onRemoteDraw = (operation) => {
        currentOperations.push(operation);
        canvasEngine.drawOperation(operation);
        // Update undo/redo buttons after any operation
        updateUndoRedoButtons(currentOperations.length > 0, false);
    };

    // Remote cursor
    wsManager.onRemoteCursor = (data) => {
        updateRemoteCursor(data);
    };

    // User joined
    wsManager.onUserJoined = (user) => {
        updateUserList(wsManager.getAllUsers());
        showNotification(`${user.name} joined`, user.color);
    };

    // User left
    wsManager.onUserLeft = (data) => {
        updateUserList(wsManager.getAllUsers());
        removeRemoteCursor(data.userId);
        showNotification(`${data.userName} left`, '#FF6B6B');
    };

    // Undo applied
    wsManager.onUndoApplied = (data) => {
        // Remove last operation and redraw
        if (currentOperations.length > 0) {
            currentOperations.pop();
            canvasEngine.setOperations(currentOperations);
        }
        updateUndoRedoButtons(data.canUndo, data.canRedo);
    };

    // Redo applied
    wsManager.onRedoApplied = (data) => {
        // Add the redone operation back and redraw entire canvas
        if (data.operation) {
            currentOperations.push(data.operation);
            canvasEngine.setOperations(currentOperations);
        }
        updateUndoRedoButtons(data.canUndo, data.canRedo);
    };

    // Canvas cleared
    wsManager.onCanvasCleared = () => {
        currentOperations = [];
        canvasEngine.clear();
        updateUndoRedoButtons(false, false);
    };
}

/**
 * Setup UI event listeners
 */
function setupUIListeners() {
    // Tool selection
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const tool = btn.dataset.tool;
            canvasEngine.setTool(tool);
        });
    });

    // Color Picker State
    let currentColor = { r: 255, g: 107, b: 107 }; // #FF6B6B
    let currentHue = 0;
    let currentSaturation = 100;
    let currentLightness = 71;
    let isDraggingSL = false;

    // Color Conversion Utilities
    function rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(x => {
            const hex = Math.round(x).toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        }).join('');
    }

    function hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }

    function rgbToHsl(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        let h, s, l = (max + min) / 2;

        if (max === min) {
            h = s = 0;
        } else {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
                case g: h = ((b - r) / d + 2) / 6; break;
                case b: h = ((r - g) / d + 4) / 6; break;
            }
        }

        return {
            h: Math.round(h * 360),
            s: Math.round(s * 100),
            l: Math.round(l * 100)
        };
    }

    function hslToRgb(h, s, l) {
        h /= 360;
        s /= 100;
        l /= 100;
        let r, g, b;

        if (s === 0) {
            r = g = b = l;
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1 / 6) return p + (q - p) * 6 * t;
                if (t < 1 / 2) return q;
                if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
                return p;
            };
            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            r = hue2rgb(p, q, h + 1 / 3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1 / 3);
        }

        return {
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255)
        };
    }

    // Initialize S/L Picker Canvas
    const slPicker = document.getElementById('sl-picker');
    const slCtx = slPicker.getContext('2d');
    const slCursor = document.getElementById('sl-cursor');

    function drawSLPicker() {
        const width = slPicker.width;
        const height = slPicker.height;

        // Create gradient
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const s = (x / width) * 100;
                const l = 100 - (y / height) * 100;
                const rgb = hslToRgb(currentHue, s, l);
                slCtx.fillStyle = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
                slCtx.fillRect(x, y, 1, 1);
            }
        }
    }

    function updateSLCursor() {
        const x = (currentSaturation / 100) * slPicker.width;
        const y = ((100 - currentLightness) / 100) * slPicker.height;
        slCursor.style.left = `${x}px`;
        slCursor.style.top = `${y}px`;
    }

    function updateColorDisplay() {
        const hex = rgbToHex(currentColor.r, currentColor.g, currentColor.b);
        document.getElementById('current-color').style.background = hex;
        document.getElementById('color-hex-text').textContent = hex;
        canvasEngine.setColor(hex);
    }

    function updateAllColorControls() {
        // Update RGB sliders
        document.getElementById('r-slider').value = currentColor.r;
        document.getElementById('g-slider').value = currentColor.g;
        document.getElementById('b-slider').value = currentColor.b;
        document.getElementById('r-value').textContent = currentColor.r;
        document.getElementById('g-value').textContent = currentColor.g;
        document.getElementById('b-value').textContent = currentColor.b;

        // Update hex input
        const hex = rgbToHex(currentColor.r, currentColor.g, currentColor.b);
        document.getElementById('hex-input').value = hex;

        // Update hue slider
        document.getElementById('hue-slider').value = currentHue;

        // Update S/L picker
        drawSLPicker();
        updateSLCursor();
        updateColorDisplay();
    }

    function setColorFromRGB(r, g, b) {
        currentColor = { r, g, b };
        const hsl = rgbToHsl(r, g, b);
        currentHue = hsl.h;
        currentSaturation = hsl.s;
        currentLightness = hsl.l;
        updateAllColorControls();
    }

    function setColorFromHSL(h, s, l) {
        currentHue = h;
        currentSaturation = s;
        currentLightness = l;
        currentColor = hslToRgb(h, s, l);
        updateAllColorControls();
    }

    // S/L Picker Events
    slPicker.addEventListener('mousedown', (e) => {
        isDraggingSL = true;
        handleSLPickerMove(e);
    });

    slPicker.addEventListener('mousemove', (e) => {
        if (isDraggingSL) {
            handleSLPickerMove(e);
        }
    });

    document.addEventListener('mouseup', () => {
        isDraggingSL = false;
    });

    function handleSLPickerMove(e) {
        const rect = slPicker.getBoundingClientRect();
        const x = Math.max(0, Math.min(e.clientX - rect.left, slPicker.width));
        const y = Math.max(0, Math.min(e.clientY - rect.top, slPicker.height));

        const s = (x / slPicker.width) * 100;
        const l = 100 - (y / slPicker.height) * 100;

        setColorFromHSL(currentHue, s, l);
    }

    // Hue Slider
    const hueSlider = document.getElementById('hue-slider');
    hueSlider.addEventListener('input', (e) => {
        const h = parseInt(e.target.value);
        setColorFromHSL(h, currentSaturation, currentLightness);
    });

    // RGB Sliders
    const rSlider = document.getElementById('r-slider');
    const gSlider = document.getElementById('g-slider');
    const bSlider = document.getElementById('b-slider');

    rSlider.addEventListener('input', (e) => {
        const r = parseInt(e.target.value);
        setColorFromRGB(r, currentColor.g, currentColor.b);
    });

    gSlider.addEventListener('input', (e) => {
        const g = parseInt(e.target.value);
        setColorFromRGB(currentColor.r, g, currentColor.b);
    });

    bSlider.addEventListener('input', (e) => {
        const b = parseInt(e.target.value);
        setColorFromRGB(currentColor.r, currentColor.g, b);
    });

    // Hex Input
    const hexInput = document.getElementById('hex-input');
    hexInput.addEventListener('change', (e) => {
        let hex = e.target.value.trim();

        // Handle 3-digit hex codes
        if (hex.match(/^#?[0-9A-Fa-f]{3}$/)) {
            hex = '#' + hex.replace('#', '').split('').map(c => c + c).join('');
        }

        // Validate hex
        if (hex.match(/^#?[0-9A-Fa-f]{6}$/)) {
            if (!hex.startsWith('#')) hex = '#' + hex;
            const rgb = hexToRgb(hex);
            if (rgb) {
                setColorFromRGB(rgb.r, rgb.g, rgb.b);
            }
        } else {
            // Invalid hex, reset to current color
            hexInput.value = rgbToHex(currentColor.r, currentColor.g, currentColor.b);
        }
    });

    // Color Presets
    document.querySelectorAll('.color-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            const hex = btn.dataset.color;
            const rgb = hexToRgb(hex);
            if (rgb) {
                setColorFromRGB(rgb.r, rgb.g, rgb.b);
            }
        });
    });

    // Initialize color picker
    drawSLPicker();
    updateSLCursor();
    updateColorDisplay();

    // Stroke width
    const strokeSlider = document.getElementById('stroke-width');
    const strokeValue = document.querySelector('.slider-value');
    strokeSlider.addEventListener('input', (e) => {
        const width = e.target.value;
        strokeValue.textContent = `${width}px`;
        canvasEngine.setStrokeWidth(parseInt(width));
    });

    // Undo button
    document.getElementById('undo-btn').addEventListener('click', () => {
        wsManager.undo();
    });

    // Redo button
    document.getElementById('redo-btn').addEventListener('click', () => {
        wsManager.redo();
    });

    // Clear button
    document.getElementById('clear-btn').addEventListener('click', () => {
        if (confirm('Are you sure you want to clear the canvas? This will affect all users.')) {
            wsManager.clearCanvas();
        }
    });

    // Download button
    document.getElementById('download-btn').addEventListener('click', () => {
        downloadCanvas();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + Z for undo
        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            wsManager.undo();
        }

        // Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z for redo
        if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
            e.preventDefault();
            wsManager.redo();
        }

        // B for brush
        if (e.key === 'b' || e.key === 'B') {
            document.querySelector('[data-tool="brush"]').click();
        }

        // E for eraser
        if (e.key === 'e' || e.key === 'E') {
            document.querySelector('[data-tool="eraser"]').click();
        }
    });
}

/**
 * Update connection status indicator
 */
function updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connection-status');
    const statusText = statusEl.querySelector('.status-text');

    if (connected) {
        statusEl.classList.remove('disconnected');
        statusEl.classList.add('connected');
        statusText.textContent = 'Connected';
    } else {
        statusEl.classList.remove('connected');
        statusEl.classList.add('disconnected');
        statusText.textContent = 'Disconnected';
    }
}

/**
 * Update user list display
 */
function updateUserList(users) {
    const userList = document.getElementById('user-list');
    userList.innerHTML = '';

    users.forEach(user => {
        const userItem = document.createElement('div');
        userItem.className = 'user-item';
        userItem.innerHTML = `
      <div class="user-color" style="background: ${user.color}"></div>
      <div class="user-name">${user.name}</div>
      ${user.id === wsManager.userId ? '<span class="user-you">(You)</span>' : ''}
    `;
        userList.appendChild(userItem);
    });
}

/**
 * Update remote cursor position
 */
function updateRemoteCursor(data) {
    const cursorsContainer = document.getElementById('cursors-container');
    let cursorEl = remoteCursors.get(data.userId);

    if (!cursorEl) {
        cursorEl = document.createElement('div');
        cursorEl.className = 'remote-cursor';
        cursorEl.innerHTML = `
      <div class="cursor-dot" style="background: ${data.userColor}"></div>
      <div class="cursor-label" style="background: ${data.userColor}">${data.userName}</div>
    `;
        cursorsContainer.appendChild(cursorEl);
        remoteCursors.set(data.userId, cursorEl);
    }

    // Update position
    cursorEl.style.left = `${data.x}px`;
    cursorEl.style.top = `${data.y}px`;
}

/**
 * Remove remote cursor
 */
function removeRemoteCursor(userId) {
    const cursorEl = remoteCursors.get(userId);
    if (cursorEl) {
        cursorEl.remove();
        remoteCursors.delete(userId);
    }
}

/**
 * Update undo/redo button states
 */
function updateUndoRedoButtons(canUndo, canRedo) {
    document.getElementById('undo-btn').disabled = !canUndo;
    document.getElementById('redo-btn').disabled = !canRedo;
}

/**
 * Download canvas as image
 */
function downloadCanvas() {
    const canvas = document.getElementById('canvas');

    // Convert canvas to blob
    canvas.toBlob((blob) => {
        // Create download link
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        // Generate filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
        link.download = `canvas-${timestamp}.png`;

        link.href = url;
        link.click();

        // Clean up
        URL.revokeObjectURL(url);
    }, 'image/png');
}

/**
 * Show notification
 */
function showNotification(message, color) {
    // Simple console log for now - could be enhanced with toast notifications
    console.log(`[${color}] ${message}`);
}

// Start application when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
