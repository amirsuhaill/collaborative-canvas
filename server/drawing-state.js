const { v4: uuidv4 } = require('uuid');

/**
 * Manages the drawing state for a canvas session
 * Handles operation history, undo/redo, and state synchronization
 */
class DrawingState {
  constructor() {
    this.operations = []; // All drawing operations
    this.currentIndex = -1; // Current position in history (for undo/redo)
    this.maxOperations = 1000; // Limit to prevent memory issues
  }

  /**
   * Add a new drawing operation
   * Removes any operations after current index (redo history)
   */
  addOperation(operation) {
    // Remove redo history if we're not at the end
    if (this.currentIndex < this.operations.length - 1) {
      this.operations = this.operations.slice(0, this.currentIndex + 1);
    }

    // Add timestamp and unique ID
    const op = {
      ...operation,
      id: uuidv4(),
      timestamp: Date.now()
    };

    this.operations.push(op);
    this.currentIndex++;

    // Prune old operations if we exceed max
    if (this.operations.length > this.maxOperations) {
      const removeCount = this.operations.length - this.maxOperations;
      this.operations = this.operations.slice(removeCount);
      this.currentIndex -= removeCount;
    }

    return op;
  }

  /**
   * Undo the last operation
   * Returns the operation that was undone, or null
   */
  undo() {
    if (this.currentIndex >= 0) {
      const undoneOp = this.operations[this.currentIndex];
      this.currentIndex--;
      return undoneOp;
    }
    return null;
  }

  /**
   * Redo the next operation
   * Returns the operation that was redone, or null
   */
  redo() {
    if (this.currentIndex < this.operations.length - 1) {
      this.currentIndex++;
      const redoneOp = this.operations[this.currentIndex];
      return redoneOp;
    }
    return null;
  }

  /**
   * Get all currently visible operations (up to currentIndex)
   */
  getVisibleOperations() {
    return this.operations.slice(0, this.currentIndex + 1);
  }

  /**
   * Get full state for new users joining
   */
  getFullState() {
    return {
      operations: this.getVisibleOperations(),
      currentIndex: this.currentIndex,
      totalOperations: this.operations.length
    };
  }

  /**
   * Check if undo is available
   */
  canUndo() {
    return this.currentIndex >= 0;
  }

  /**
   * Check if redo is available
   */
  canRedo() {
    return this.currentIndex < this.operations.length - 1;
  }

  /**
   * Clear all operations
   */
  clear() {
    this.operations = [];
    this.currentIndex = -1;
  }
}

module.exports = DrawingState;
