#pragma once

#include "common/dynamic_array.hpp"
#include "graph/graph.hpp"

#include <limits>

namespace crowdflow::dsa {

/**
 * Ordered vertex sequence produced by BFS or DFS traversal.
 */
struct TraversalResult {
    int start_vertex = -1;
    DynamicArray<int> visit_order;
};

/**
 * Shortest-path result produced by Dijkstra's algorithm.
 */
struct PathResult {
    bool found = false;
    double total_cost = std::numeric_limits<double>::infinity();
    DynamicArray<int> path;
};

/**
 * Performs Breadth-First Search starting from start_id using CircularQueue and HashTable.
 * Respects blocked edges by default (set respect_blocked = false to traverse all edges).
 * Throws std::invalid_argument if start_id does not exist in graph.
 */
[[nodiscard]] TraversalResult bfs(const Graph& graph,
                                  int start_id,
                                  bool respect_blocked = true);

/**
 * Performs Depth-First Search starting from start_id using an explicit stack and HashTable.
 * Respects blocked edges by default (set respect_blocked = false to traverse all edges).
 * Throws std::invalid_argument if start_id does not exist in graph.
 */
[[nodiscard]] TraversalResult dfs(const Graph& graph,
                                  int start_id,
                                  bool respect_blocked = true);

/**
 * Dynamic edge-cost evaluator for congestion- and safety-aware pathfinding.
 * Writes finite non-negative traversal cost to out_cost and returns true if
 * the edge is traversable, or returns false if it should be skipped.
 */
using EdgeCostFn = bool (*)(const EdgeInfo& edge, void* context, double& out_cost);

/**
 * Computes the minimum-distance path from source_id to target_id using Dijkstra's algorithm
 * backed by custom MinHeap and HashTable.
 * Always skips edges marked blocked.
 * Complexity: O((V + E) log V) with adjacency lists and binary MinHeap.
 * Throws std::invalid_argument if source_id or target_id does not exist in graph.
 * Returns found = false and infinite total_cost if target_id is unreachable.
 */
[[nodiscard]] PathResult dijkstra(const Graph& graph, int source_id, int target_id);

/**
 * Computes the minimum-cost path from source_id to target_id using Dijkstra's algorithm
 * with dynamically evaluated edge weights (distance, congestion, capacity, safety).
 * If cost_fn is nullptr, falls back to base edge.distance.
 * Always skips edges marked blocked or where cost_fn returns false.
 * Complexity: O((V + E) log V) assuming O(1) edge weight evaluation.
 */
[[nodiscard]] PathResult dijkstraWeighted(const Graph& graph,
                                          int source_id,
                                          int target_id,
                                          EdgeCostFn cost_fn,
                                          void* context = nullptr);

} // namespace crowdflow::dsa
