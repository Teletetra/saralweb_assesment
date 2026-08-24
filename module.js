const fs = require('node:fs');
const path = require('node:path');

/**
 * Persistent priority queue backed by two custom binary heaps.
 *
 * The min-heap provides extract_min/peek in O(log n)/O(1), while the
 * max-heap provides extract_max in O(log n). A Map stores canonical items.
 */
class PersistentPriorityQueue {
  constructor(filePath = path.join(__dirname, 'data', 'queue.json')) {
    this.filePath = filePath;
    this.items = new Map();
    this.minHeap = [];
    this.maxHeap = [];
    this.nextSequence = 1;
    this._ensureStorage();
    this._load();
  }

  _ensureStorage() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (!fs.existsSync(this.filePath)) {
      this._persist();
    }
  }

  _load() {
    const raw = fs.readFileSync(this.filePath, 'utf8');
    const state = raw.trim() ? JSON.parse(raw) : { version: 1, items: [] };
    const persistedItems = Array.isArray(state.items) ? state.items : [];

    this.items.clear();
    this.minHeap = [];
    this.maxHeap = [];
    this.nextSequence = 1;

    for (const item of persistedItems) {
      this._validateItem(item.id, item.priority, item.value);
      if (this.items.has(item.id)) {
        throw new Error(`Duplicate item id in storage: ${item.id}`);
      }
      const sequence = Number.isInteger(item.sequence) ? item.sequence : this.nextSequence;
      this.items.set(item.id, {
        id: item.id,
        priority: item.priority,
        value: item.value,
        sequence
      });
      this.nextSequence = Math.max(this.nextSequence, sequence + 1);
    }

    this._rebuildHeaps();
  }

  _persist() {
    const state = {
      version: 1,
      items: [...this.items.values()]
    };
    const tempPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempPath, this.filePath);
  }

  _validateItem(id, priority, value) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new TypeError('id must be a non-empty string');
    }
    if (!Number.isFinite(priority)) {
      throw new TypeError('priority must be a finite number');
    }
    if (value === undefined) {
      throw new TypeError('value is required');
    }
  }

  _compare(aId, bId, minMode) {
    const a = this.items.get(aId);
    const b = this.items.get(bId);
    if (a.priority !== b.priority) {
      return minMode ? a.priority < b.priority : a.priority > b.priority;
    }
    // Stable FIFO order when priorities are equal.
    return a.sequence < b.sequence;
  }

  _siftUp(heap, index, minMode) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (!this._compare(heap[index], heap[parent], minMode)) break;
      [heap[index], heap[parent]] = [heap[parent], heap[index]];
      index = parent;
    }
  }

  _siftDown(heap, index, minMode) {
    while (true) {
      const left = index * 2 + 1;
      const right = index * 2 + 2;
      let best = index;

      if (left < heap.length && this._compare(heap[left], heap[best], minMode)) {
        best = left;
      }
      if (right < heap.length && this._compare(heap[right], heap[best], minMode)) {
        best = right;
      }
      if (best === index) break;

      [heap[index], heap[best]] = [heap[best], heap[index]];
      index = best;
    }
  }

  _heapify(heap, minMode) {
    for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i -= 1) {
      this._siftDown(heap, i, minMode);
    }
  }

  _rebuildHeaps() {
    const ids = [...this.items.keys()];
    this.minHeap = [...ids];
    this.maxHeap = [...ids];
    this._heapify(this.minHeap, true);
    this._heapify(this.maxHeap, false);
  }

  _removeFromHeap(heap, id, minMode) {
    const index = heap.indexOf(id);
    if (index === -1) return;

    const last = heap.pop();
    if (index >= heap.length) return;

    heap[index] = last;
    this._siftUp(heap, index, minMode);
    this._siftDown(heap, index, minMode);
  }

  insert(id, priority, value) {
    this._validateItem(id, priority, value);
    if (this.items.has(id)) {
      throw new Error(`Item '${id}' already exists`);
    }

    const item = {
      id,
      priority,
      value,
      sequence: this.nextSequence++
    };

    this.items.set(id, item);
    this.minHeap.push(id);
    this.maxHeap.push(id);
    this._siftUp(this.minHeap, this.minHeap.length - 1, true);
    this._siftUp(this.maxHeap, this.maxHeap.length - 1, false);
    this._persist();
    return { ...item };
  }

  peek() {
    return this.is_empty() ? null : this.get(this.minHeap[0]);
  }

  extract_min() {
    if (this.is_empty()) return null;
    const id = this.minHeap[0];
    const item = this.get(id);
    this.delete(id);
    return item;
  }

  extract_max() {
    if (this.is_empty()) return null;
    const id = this.maxHeap[0];
    const item = this.get(id);
    this.delete(id);
    return item;
  }

  update(id, priority, value) {
    if (!this.items.has(id)) {
      throw new Error(`Item '${id}' not found`);
    }
    if (!Number.isFinite(priority)) {
      throw new TypeError('priority must be a finite number');
    }

    const current = this.items.get(id);
    current.priority = priority;
    if (value !== undefined) current.value = value;
    this._rebuildHeaps();
    this._persist();
    return { ...current };
  }

  delete(id) {
    if (!this.items.has(id)) {
      throw new Error(`Item '${id}' not found`);
    }

    const item = { ...this.items.get(id) };
    this.items.delete(id);
    this._removeFromHeap(this.minHeap, id, true);
    this._removeFromHeap(this.maxHeap, id, false);
    this._persist();
    return item;
  }

  is_empty() {
    return this.items.size === 0;
  }

  size() {
    return this.items.size;
  }

  get(id) {
    const item = this.items.get(id);
    return item ? { ...item } : null;
  }

  list() {
    return [...this.items.values()]
      .sort((a, b) => a.priority - b.priority || a.sequence - b.sequence)
      .map(item => ({ ...item }));
  }
}

module.exports = { PersistentPriorityQueue };
