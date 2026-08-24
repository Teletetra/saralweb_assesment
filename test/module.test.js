const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { PersistentPriorityQueue } = require('../module');

function makeQueue() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saralweb-pq-'));
  const file = path.join(dir, 'queue.json');
  return { queue: new PersistentPriorityQueue(file), file };
}

test('insert + peek returns minimum priority', () => {
  const { queue } = makeQueue();
  queue.insert('a', 10, 'A');
  queue.insert('b', 2, 'B');
  queue.insert('c', 5, 'C');

  assert.equal(queue.peek().id, 'b');
  assert.equal(queue.size(), 3);
});

test('extract_min removes the minimum-priority item', () => {
  const { queue } = makeQueue();
  queue.insert('a', 10, 'A');
  queue.insert('b', 2, 'B');
  queue.insert('c', 5, 'C');

  assert.equal(queue.extract_min().id, 'b');
  assert.equal(queue.peek().id, 'c');
});

test('extract_max removes the maximum-priority item', () => {
  const { queue } = makeQueue();
  queue.insert('a', 10, 'A');
  queue.insert('b', 2, 'B');
  queue.insert('c', 5, 'C');

  assert.equal(queue.extract_max().id, 'a');
  assert.equal(queue.size(), 2);
});

test('update changes an item priority and restores heap order', () => {
  const { queue } = makeQueue();
  queue.insert('a', 10, 'A');
  queue.insert('b', 5, 'B');

  const updated = queue.update('a', 1, 'updated');

  assert.equal(updated.id, 'a');
  assert.equal(queue.peek().id, 'a');
  assert.equal(queue.peek().value, 'updated');
});

test('delete removes an arbitrary item', () => {
  const { queue } = makeQueue();
  queue.insert('a', 10, 'A');
  queue.insert('b', 5, 'B');

  const deleted = queue.delete('b');

  assert.equal(deleted.id, 'b');
  assert.equal(queue.get('b'), null);
  assert.equal(queue.size(), 1);
});

test('state persists across queue recreation', () => {
  const { queue, file } = makeQueue();
  queue.insert('job-1', 10, { task: 'email' });
  queue.insert('job-2', 1, { task: 'payment' });

  const restored = new PersistentPriorityQueue(file);

  assert.equal(restored.size(), 2);
  assert.equal(restored.peek().id, 'job-2');
  assert.deepEqual(restored.get('job-1').value, { task: 'email' });
});

test('equal priorities are FIFO-stable', () => {
  const { queue } = makeQueue();
  queue.insert('first', 5, 'first');
  queue.insert('second', 5, 'second');
  queue.insert('third', 5, 'third');

  assert.equal(queue.extract_min().id, 'first');
  assert.equal(queue.extract_min().id, 'second');
  assert.equal(queue.extract_min().id, 'third');
});

test('is_empty reflects queue state', () => {
  const { queue } = makeQueue();
  assert.equal(queue.is_empty(), true);
  queue.insert('a', 1, 'A');
  assert.equal(queue.is_empty(), false);
  queue.extract_min();
  assert.equal(queue.is_empty(), true);
});

test('duplicate ids are rejected', () => {
  const { queue } = makeQueue();
  queue.insert('a', 1, 'A');
  assert.throws(() => queue.insert('a', 2, 'B'), /already exists/);
});
