# Saralweb SDE Assignment — Persistent Priority Queue

A production-style implementation of a persistent priority queue using **JavaScript, Node.js and Express.js**.

## Assignment mapping

The required module is `module.js` and exposes:

- `insert`
- `extract_min`
- `extract_max`
- `peek`
- `update`
- `delete`
- `is_empty`

The queue state is persisted to a JSON file so it survives process restarts. Express provides a REST layer around the same module.

## Architecture

```text
                   REST Client
                       |
                    Express
                       |
                    server.js
                       |
                    module.js
                       |
          +------------+------------+
          |            |            |
        Map         Min Heap      Max Heap
          |            |            |
          +------------+------------+
                       |
                 queue.json
                 (persistent)
```

### Why two heaps?

A normal binary min-heap gives efficient minimum extraction but not maximum extraction. This implementation maintains both a min-heap and max-heap containing item IDs. A `Map` stores the canonical item data, preventing duplicate payload storage inside the heaps.

Equal-priority items use a monotonic `sequence` number so behavior is deterministic and FIFO-stable.

## Complexity

| Operation | Complexity |
|---|---:|
| `insert` | O(log n) |
| `extract_min` | O(log n) |
| `extract_max` | O(log n) |
| `peek` | O(1) |
| `update` | O(n) due to rebuilding both heaps |
| `delete` | O(n) due to locating the ID in both heap arrays |
| `is_empty` | O(1) |

A natural next optimization for a very large queue is to maintain per-heap index maps. That would make arbitrary `update`/`delete` operations O(log n).

## Project structure

```text
saralweb_assesment/
├── module.js              # Required primary implementation
├── server.js              # Express REST API
├── package.json
├── README.md
├── data/
│   └── queue.json         # Persistent queue state
└── test/
    └── module.test.js     # Node test runner coverage
```

## Setup

Requires Node.js 18+.

```bash
npm install
npm test
npm start
```

Development mode:

```bash
npm run dev
```

Default server:

```text
http://localhost:3000
```

The storage path can be overridden with `QUEUE_FILE`:

```bash
QUEUE_FILE=/var/lib/saralweb/queue.json npm start
```

## REST API

### Insert

```http
POST /queue
Content-Type: application/json
```

```json
{
  "id": "job-101",
  "priority": 3,
  "value": {
    "task": "process-payment"
  }
}
```

### Peek

```http
GET /queue/peek
```

Returns the minimum-priority item without removing it.

### Extract minimum

```http
POST /queue/extract-min
```

### Extract maximum

```http
POST /queue/extract-max
```

### Update

```http
PATCH /queue/job-101
Content-Type: application/json
```

```json
{
  "priority": 1,
  "value": {
    "task": "urgent-payment"
  }
}
```

### Delete

```http
DELETE /queue/job-101
```

### Get item

```http
GET /queue/job-101
```

### Check empty

```http
GET /queue/empty
```

### List queue

```http
GET /queue
```

### Health

```http
GET /health
```

## Example with curl

```bash
curl -X POST http://localhost:3000/queue \
  -H 'Content-Type: application/json' \
  -d '{"id":"job-1","priority":10,"value":"normal"}'

curl -X POST http://localhost:3000/queue \
  -H 'Content-Type: application/json' \
  -d '{"id":"job-2","priority":1,"value":"urgent"}'

curl http://localhost:3000/queue/peek
curl -X POST http://localhost:3000/queue/extract-min
curl -X POST http://localhost:3000/queue/extract-max
```

## Persistence and durability

Every mutating operation writes the queue state to `data/queue.json`. Writes use a temporary file followed by `rename`, so a completed write is not left as a partially written JSON document during normal process interruption.

For a distributed production deployment, file persistence should be replaced with PostgreSQL and transactions/locking should be added to coordinate multiple application instances.

## Real-world use cases

- **Job scheduling:** process urgent jobs before normal jobs.
- **Operating systems:** prioritize processes or work items.
- **Customer support:** serve critical incidents before low-impact requests.
- **Network systems:** prioritize latency-sensitive traffic.
- **Background workers:** consume tasks according to business priority.
- **Graph algorithms:** minimum-priority extraction is a core primitive in Dijkstra-style shortest-path processing.

## Interview discussion points

### Why not JavaScript's built-in array sorting?

Sorting the complete collection after each operation would be unnecessarily expensive. A binary heap preserves the priority ordering needed at the root while keeping insertion and extraction logarithmic.

### Why not use a library heap?

The assignment specifically evaluates understanding of priority-queue fundamentals. The heap operations are implemented directly so the data-structure behavior is explicit and discussable.

### Why expose Express endpoints?

The SDE requirements mention Node.js and web technologies. The REST layer demonstrates that the DSA module can serve as a reusable backend component without mixing HTTP concerns into the core data structure.
