const express = require('express');
const path = require('node:path');
const { PersistentPriorityQueue } = require('./module');

const app = express();
app.use(express.json());

const queue = new PersistentPriorityQueue(
  process.env.QUEUE_FILE || path.join(__dirname, 'data', 'queue.json')
);

function handle(handler) {
  return (req, res) => {
    try {
      handler(req, res);
    } catch (error) {
      let status = 500;
      if (error instanceof TypeError) status = 400;
      else if (error.message.includes('not found')) status = 404;
      else if (error.message.includes('already exists')) status = 409;
      res.status(status).json({ error: error.message });
    }
  };
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok', queue_size: queue.size(), persistent: true });
});

app.post('/queue', handle((req, res) => {
  const { id, priority, value } = req.body;
  res.status(201).json(queue.insert(id, priority, value));
}));

app.get('/queue', (req, res) => {
  res.json({ size: queue.size(), items: queue.list() });
});

app.get('/queue/peek', handle((req, res) => {
  const item = queue.peek();
  if (!item) return res.status(404).json({ error: 'Queue is empty' });
  return res.json(item);
}));

app.post('/queue/extract-min', handle((req, res) => {
  const item = queue.extract_min();
  if (!item) return res.status(404).json({ error: 'Queue is empty' });
  return res.json(item);
}));

app.post('/queue/extract-max', handle((req, res) => {
  const item = queue.extract_max();
  if (!item) return res.status(404).json({ error: 'Queue is empty' });
  return res.json(item);
}));

app.patch('/queue/:id', handle((req, res) => {
  const { priority, value } = req.body;
  res.json(queue.update(req.params.id, priority, value));
}));

app.delete('/queue/:id', handle((req, res) => {
  res.json(queue.delete(req.params.id));
}));

app.get('/queue/:id', handle((req, res) => {
  const item = queue.get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  return res.json(item);
}));

app.get('/queue/empty', (req, res) => {
  res.json({ is_empty: queue.is_empty() });
});

const PORT = Number(process.env.PORT) || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Persistent Priority Queue API running on port ${PORT}`);
  });
}

module.exports = app;
