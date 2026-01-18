/**
 * Canvas Drawing Engine
 * Handles all canvas operations, drawing tools, and rendering
 */
class CanvasEngine {
    constructor(canvasElement) {
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d', { willReadFrequently: false });

        // Canvas state
        this.isDrawing = false;
        this.currentPath = [];
        this.operations = [];

        // Drawing settings
        this.tool = 'brush';
        this.color = '#FF6B6B';
        this.strokeWidth = 5;

        // Performance optimization
        this.lastPoint = null;
        this.animationFrameId = null;

        this.setupCanvas();
        this.setupEventListeners();
    }

    /**
     * Setup canvas size and properties
     */
    setupCanvas() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());

        // Set canvas rendering properties
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
    }

    /**
     * Resize canvas to fill window
     */
    resizeCanvas() {
        const oldOperations = [...this.operations];

        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;

        // Redraw all operations after resize
        this.redrawCanvas(oldOperations);
    }

    /**
     * Setup mouse and touch event listeners
     */
    setupEventListeners() {
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.canvas.addEventListener('mousemove', (e) => this.draw(e));
        this.canvas.addEventListener('mouseup', () => this.stopDrawing());
        this.canvas.addEventListener('mouseleave', () => this.stopDrawing());

        // Touch events for mobile
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.startDrawing(touch);
        }, { passive: false });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.draw(touch);
        }, { passive: false });

        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.stopDrawing();
        }, { passive: false });
    }

    /**
     * Get coordinates relative to canvas
     */
    getCoordinates(event) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (this.canvas.width / rect.width),
            y: (event.clientY - rect.top) * (this.canvas.height / rect.height)
        };
    }

    /**
     * Start drawing
     */
    startDrawing(event) {
        this.isDrawing = true;
        const point = this.getCoordinates(event);
        this.currentPath = [point];
        this.lastPoint = point;

        // Emit start event for network sync
        if (this.onDrawStart) {
            this.onDrawStart({
                x: point.x,
                y: point.y,
                color: this.color,
                width: this.strokeWidth,
                tool: this.tool
            });
        }
    }

    /**
     * Draw on canvas
     */
    draw(event) {
        if (!this.isDrawing) {
            // Track cursor for remote cursor display
            if (this.onCursorMove) {
                const point = this.getCoordinates(event);
                this.onCursorMove(point);
            }
            return;
        }

        const point = this.getCoordinates(event);
        this.currentPath.push(point);

        // Use requestAnimationFrame for smooth rendering
        if (!this.animationFrameId) {
            this.animationFrameId = requestAnimationFrame(() => {
                this.renderCurrentPath();
                this.animationFrameId = null;
            });
        }

        // Emit draw event for network sync (throttled)
        if (this.onDrawMove && this.currentPath.length % 3 === 0) {
            // Send every 3rd point to reduce network traffic
            this.onDrawMove({
                points: this.currentPath.slice(-3)
            });
        }
    }

    /**
     * Stop drawing
     */
    stopDrawing() {
        if (!this.isDrawing) return;

        this.isDrawing = false;

        if (this.currentPath.length > 0) {
            // Emit end event for network sync
            if (this.onDrawEnd) {
                this.onDrawEnd({
                    points: this.currentPath,
                    color: this.color,
                    width: this.strokeWidth,
                    tool: this.tool
                });
            }
        }

        this.currentPath = [];
        this.lastPoint = null;
    }

    /**
     * Render current path being drawn
     */
    renderCurrentPath() {
        if (this.currentPath.length < 2) return;

        this.ctx.strokeStyle = this.tool === 'eraser' ? '#ffffff' : this.color;
        this.ctx.lineWidth = this.strokeWidth;
        this.ctx.globalCompositeOperation = this.tool === 'eraser' ? 'destination-out' : 'source-over';

        this.ctx.beginPath();

        // Draw smooth curve through points
        for (let i = 1; i < this.currentPath.length; i++) {
            const prev = this.currentPath[i - 1];
            const curr = this.currentPath[i];

            if (i === 1) {
                this.ctx.moveTo(prev.x, prev.y);
            }

            // Use quadratic curves for smoother lines
            const midX = (prev.x + curr.x) / 2;
            const midY = (prev.y + curr.y) / 2;
            this.ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }

        this.ctx.stroke();
        this.ctx.globalCompositeOperation = 'source-over';
    }

    /**
     * Draw a complete operation (from history or remote)
     */
    drawOperation(operation) {
        if (!operation.points || operation.points.length < 2) return;

        this.ctx.strokeStyle = operation.tool === 'eraser' ? '#ffffff' : operation.color;
        this.ctx.lineWidth = operation.width;
        this.ctx.globalCompositeOperation = operation.tool === 'eraser' ? 'destination-out' : 'source-over';

        this.ctx.beginPath();

        const points = operation.points;
        this.ctx.moveTo(points[0].x, points[0].y);

        for (let i = 1; i < points.length; i++) {
            const prev = points[i - 1];
            const curr = points[i];
            const midX = (prev.x + curr.x) / 2;
            const midY = (prev.y + curr.y) / 2;
            this.ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }

        this.ctx.stroke();
        this.ctx.globalCompositeOperation = 'source-over';
    }

    /**
     * Redraw entire canvas from operations list
     */
    redrawCanvas(operations) {
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Redraw all operations
        operations.forEach(op => this.drawOperation(op));
    }

    /**
     * Set drawing tool
     */
    setTool(tool) {
        this.tool = tool;
        this.canvas.style.cursor = tool === 'eraser' ? 'grab' : 'crosshair';
    }

    /**
     * Set drawing color
     */
    setColor(color) {
        this.color = color;
    }

    /**
     * Set stroke width
     */
    setStrokeWidth(width) {
        this.strokeWidth = width;
    }

    /**
     * Clear the canvas
     */
    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.operations = [];
    }

    /**
     * Add operation to local history
     */
    addOperation(operation) {
        this.operations.push(operation);
    }

    /**
     * Set operations (for sync)
     */
    setOperations(operations) {
        this.operations = operations;
        this.redrawCanvas(operations);
    }

    /**
     * Get canvas data URL (for export)
     */
    toDataURL() {
        return this.canvas.toDataURL('image/png');
    }
}

// Export for use in main.js
window.CanvasEngine = CanvasEngine;
