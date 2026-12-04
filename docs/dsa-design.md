# Crowdflow DSA Design & Complexity Analysis

All four core data structures in `engine/` are implemented in C++20 from scratch without using `std::vector`, `std::list`, `std::map`, `std::unordered_map`, `std::queue`, `std::priority_queue`, or `std::set`.

---

## 1. Custom Graph (`crowdflow::dsa::Graph`)

### Representation & Logic

- **Vertex Storage**: A manually managed array of `VertexSlot` structs (`slots_`). Each active slot stores `Vertex{id, name, type, capacity}` and `EdgeNode* head`, the head of a manually allocated singly-linked adjacency list.
- **Vertex Lookup**: A custom `HashTable<int, std::size_t>` (`id_to_slot_`) maps arbitrary non-negative unique vertex IDs to slot indices in $O(1)$ average time.
- **Slot Reuse**: Deleted vertices push their slot index onto an intrusive free-list (`free_head_`), allowing subsequent `addVertex` calls to reuse freed slots without shifting existing indices.
- **Directed & Undirected Edges**:
  - `addDirectedEdge(from, to, distance, capacity, load, blocked)` walks `slots_[from_slot].head` to prevent duplicates and appends a new `EdgeNode` at the tail (preserving deterministic insertion order).
  - `addUndirectedEdge(u, v, ...)` checks both directions atomically before inserting `(u, v)` and `(v, u)` so duplicate edges never leave a half-inserted undirected link.
- **Deletion**: `removeVertex(id)` frees all outgoing `EdgeNode`s from `id`, scans active slots to unlink incoming `EdgeNode`s pointing to `id`, erases `id` from `id_to_slot_`, and recycles the slot.

### Complexity ($V$ = vertices, $E$ = directed arcs, $\deg^+(v)$ = out-degree of $v$)

| Operation | Time Complexity | Space Complexity | Notes |
|---|---|---|---|
| `addVertex` | $O(1)$ amortized | $O(1)$ amortized | Hash insert + occasional slot array doubling |
| `removeVertex` | $O(V + E)$ | $O(1)$ | Frees outgoing arcs + scans active slots for incoming arcs |
| `hasVertex` / `findVertex` / `getVertex` | $O(1)$ expected | $O(1)$ | Open-addressed hash lookup |
| `addDirectedEdge` / `addUndirectedEdge` | $O(\deg^+(u))$ (or $+\deg^+(v)$) | $O(1)$ | Checks duplicate edge in adjacency list |
| `removeDirectedEdge` / `removeUndirectedEdge` | $O(\deg^+(u))$ (or $+\deg^+(v)$) | $O(1)$ | Unlinks matching `EdgeNode` |
| `updateDirectedEdge` / `setEdgeBlocked` / `setEdgeLoad` | $O(\deg^+(u))$ | $O(1)$ | Direct in-place attribute mutation |
| `hasEdge` / `findEdge` | $O(\deg^+(u))$ | $O(1)$ | Traverses source adjacency list |
| `getNeighbors` | $O(\deg^+(u))$ | $O(\deg^+(u))$ | Copies outgoing `EdgeInfo` entries |
| Total Graph Storage | — | $O(V + E)$ | Linear in active/high-water slots + edges |

---

## 2. Custom Circular Queue (`crowdflow::dsa::CircularQueue<T>`)

### Representation & Logic

- Backed by a raw heap-allocated array `T* data_` with `head_`, `tail_`, `size_`, `capacity_`, and `allow_resize_`.
- `enqueue` advances `tail_ = (tail_ + 1) % capacity_`.
- `dequeue` advances `head_ = (head_ + 1) % capacity_`.
- **Bounded vs Resizable Mode**:
  - When `allow_resize_ == false`, `enqueue` throws `std::overflow_error` and `tryEnqueue` returns `false` if `full()`.
  - When `allow_resize_ == true`, `enqueue` doubles capacity via `resize(capacity_ * 2)` when `full()`, unrolling wrapped elements `(head_ + i) % capacity_` into contiguous indices `0 .. size_ - 1` of the new buffer.
- Empty `dequeue()`, `front()`, and `rear()` calls throw `std::underflow_error`.

### Complexity ($n$ = queued elements)

| Operation | Time Complexity | Space Complexity |
|---|---|---|
| `enqueue` / `tryEnqueue` | $O(1)$ amortized ($O(1)$ worst-case when bounded) | $O(1)$ amortized |
| `dequeue` | $O(1)$ | $O(1)$ |
| `front` / `rear` | $O(1)$ | $O(1)$ |
| `resize` | $O(n)$ | $O(\text{new\_capacity})$ |
| `size` / `empty` / `full` / `clear` | $O(1)$ | $O(1)$ |

---

## 3. Custom Binary Heaps (`MinHeap<T>` & `MaxHeap<T>`)

### Representation & Logic

- Implemented as `BinaryHeap<T, HasHigherPriority>` over a raw array `T* data_` with `size_` and `capacity_`.
- `MinHeap<T>` uses `MinPriority<T>` (`a < b`); `MaxHeap<T>` uses `MaxPriority<T>` (`a > b`).
- `insert` appends at `data_[size_]` and restores heap order via `siftUp` (`parent = (idx - 1) / 2`).
- `extract` moves `data_[0]` out, places `data_[size_ - 1]` at root, and restores heap order via `siftDown` (`left = 2*idx + 1`, `right = 2*idx + 2`).
- `heapify(items, count)` copies all elements and runs Floyd's bottom-up `siftDown` from `(size_ / 2) - 1` down to `0`.
- Duplicate priorities are handled naturally because `comp_(a, b)` is strict (`<` or `>`), avoiding unnecessary swaps on ties.

### Complexity ($n$ = heap elements)

| Operation | Time Complexity | Space Complexity |
|---|---|---|
| `insert` | $O(\log n)$ amortized | $O(1)$ amortized |
| `peek` | $O(1)$ | $O(1)$ |
| `extract` | $O(\log n)$ | $O(1)$ |
| `heapify` (bottom-up Floyd build) | $O(n)$ | $O(n)$ |
| `size` / `empty` / `clear` | $O(1)$ | $O(1)$ |

---

## 4. Custom Hash Table (`crowdflow::dsa::HashTable<K, V, Hash>`)

### Representation & Logic

- **Collision Handling**: Open addressing with linear probing:
  $$h(k, i) = (\text{hash}(k) + i) \bmod m$$
  where capacity $m \ge 8$ is always a power of two (making step size $1$ coprime to $m$).
- **Default Hashing**: SplitMix64 integer finalizer for integral keys (eliminating sequential-ID clustering) and 64-bit FNV-1a for `std::string`.
- **Tombstone Deletion**: Each slot carries `SlotState { Empty, Occupied, Tombstone }` plus aligned raw storage managed with `std::construct_at` / `std::destroy_at`.
  - `remove(key)` destroys the entry and sets `Tombstone` so subsequent probes past that slot do not terminate prematurely.
  - `insert` records the first `Tombstone` seen along the probe chain, continues probing until finding either a matching `Occupied` key (preventing duplicates) or `Empty`, and reuses the first `Tombstone` only after confirming the key is absent.
- **Load Factor & Rehashing**:
  - `loadFactor()` = `size_ / capacity_`
  - `effectiveLoadFactor()` = `(size_ + tombstone_count_) / capacity_`
  - Before inserting when `(size_ + tombstone_count_ + 1) / capacity_ > max_load_factor_` (default `0.70`), the table rehashes: doubling capacity if live entries exceed `0.75 * max_load_factor_`, or rehashing at current capacity to purge accumulated tombstones.

### Complexity ($n$ = live keys, $m$ = capacity)

| Operation | Average Time | Worst-Case Time | Space |
|---|---|---|---|
| `insert` / `insertUnique` | $O(1)$ amortized | $O(n)$ | $O(1)$ amortized |
| `search` / `contains` | $O(1)$ | $O(n)$ | $O(1)$ |
| `remove` | $O(1)$ | $O(n)$ | $O(1)$ |
| `rehash` | $O(m)$ | $O(m)$ | $O(m)$ |

---

## 5. Graph Algorithms (`engine/include/algorithms/graph_algorithms.hpp`)

### Breadth-First Search (`bfs`)

- Validates `start_id`, then uses `CircularQueue<int>` and `HashTable<int, bool>` (`visited`).
- Skips edges with `edge.blocked == true` when `respect_blocked == true`.
- **Complexity**: $O(V + E)$ expected time, $O(V)$ auxiliary space.

### Depth-First Search (`dfs`)

- Validates `start_id`, then performs iterative DFS with `DynamicArray<int>` as an explicit stack and `HashTable<int, bool>` (`visited`), pushing neighbors in reverse adjacency order so traversal matches canonical recursive order without call-stack overflow risk.
- Skips blocked edges when `respect_blocked == true`.
- **Complexity**: $O(V + E)$ expected time, $O(V)$ auxiliary space.

### Dijkstra Shortest Path (`dijkstra`)

- Validates `source_id` and `target_id`.
- Uses `MinHeap<DijkstraNode>` keyed by cumulative `distance`, plus `HashTable` maps for `dist`, `parent`, and `settled`.
- Skips any edge with `edge.blocked == true` and stops early once `target_id` is settled.
- Reconstructs both `path` (ordered vertex IDs) and `total_cost` (`infinity` and `found = false` when unreachable).
- **Complexity**: $O((V + E) \log V)$ expected time, $O(V + E)$ space (lazy heap entries for improved distances).

### Weighted Dynamic Dijkstra (`dijkstraWeighted`)

- Extends canonical Dijkstra via shared internal `dijkstraCore` accepting an `EdgeCostFn` evaluator `(const EdgeInfo&, void* context, double& out_cost)`.
- Enables real-time composite route costing combining distance, quadratic corridor load penalty, adjacent zone occupancy penalty, capacity clamping, emergency-only corridor access, and safety hazard exclusion without adding a third-party graph dependency.
- **Complexity**: $O((V + E) \log V)$ expected time with $O(1)$ per-edge weight evaluation; $O(V + E)$ auxiliary space.

### Phase 5 Applied Data-Structure Usage

- **`Graph`**: venue zones/edges, live edge `load`/`blocked` state synchronization, and incident corridor blocking/reopening.
- **`MinHeap<DijkstraNode>` & `HashTable`**: priority queue and settled/parent/distance maps in baseline & adaptive Dijkstra; $O(1)$ edge emergency-only flags, agent lookup (`agent_index_`), zone lookup (`zone_index_`), alert persistence/cooldown trackers (`alert_trackers_`), and route deduplication (`batch_decision_index`).
- **`CircularQueue<int>`**: bounded waiting queues (`queue_capacity`) inside service zones enabling overflow & wait-time measurement, and BFS queue for connectivity/validation.
- **`DynamicArray<T>`**: congestion history (`congestion_records_`), adaptive reroute logs (`routing_decisions_`), obstruction logs (`obstruction_events_`), and bounded 120-point trend series (`density_trends_`).
- **Spatial Aggregation ($O(A)$)**: single linear pass bins active agents directly into a $10 \times 7$ spatial grid instead of pairwise $O(A^2)$ neighbor scans.

---

## 6. Auxiliary Value Container (`crowdflow::dsa::DynamicArray<T>`)

Used solely to return value sequences (`getNeighbors`, `getVertexIds`, `TraversalResult::visit_order`, `PathResult::path`) and as an explicit DFS stack without using `std::vector`. Supports geometric capacity doubling ($O(1)$ amortized `pushBack`, $O(1)$ `popBack`, $O(n)$ `reverse`).
