#include "algorithms/graph_algorithms.hpp"

#include "hash_table/hash_table.hpp"
#include "heap/binary_heap.hpp"
#include "queue/circular_queue.hpp"

#include <cmath>
#include <stdexcept>

namespace crowdflow::dsa {

namespace {

struct DijkstraNode {
    double cost = 0.0;
    int vertex_id = -1;

    bool operator<(const DijkstraNode& other) const noexcept {
        if (cost != other.cost) {
            return cost < other.cost;
        }
        return vertex_id < other.vertex_id;
    }
};

PathResult dijkstraCore(const Graph& graph,
                        int source_id,
                        int target_id,
                        EdgeCostFn cost_fn,
                        void* context) {
    if (!graph.hasVertex(source_id)) {
        throw std::invalid_argument("dijkstra: source_id does not exist in graph");
    }
    if (!graph.hasVertex(target_id)) {
        throw std::invalid_argument("dijkstra: target_id does not exist in graph");
    }

    PathResult result;
    if (source_id == target_id) {
        result.found = true;
        result.total_cost = 0.0;
        result.path.pushBack(source_id);
        return result;
    }

    const std::size_t table_cap = graph.vertexCount() * 2 + 16;
    HashTable<int, double> dist(table_cap);
    HashTable<int, int> parent(table_cap);
    HashTable<int, bool> settled(table_cap);
    MinHeap<DijkstraNode> pq(16);

    dist.insert(source_id, 0.0);
    pq.insert(DijkstraNode{0.0, source_id});

    while (!pq.empty()) {
        const DijkstraNode top = pq.extract();
        if (settled.contains(top.vertex_id)) {
            continue;
        }
        settled.insert(top.vertex_id, true);

        if (top.vertex_id == target_id) {
            break;
        }

        const DynamicArray<EdgeInfo> neighbors = graph.getNeighbors(top.vertex_id);
        for (std::size_t i = 0; i < neighbors.size(); ++i) {
            const EdgeInfo& edge = neighbors[i];
            if (edge.blocked || settled.contains(edge.to)) {
                continue;
            }
            double step_cost = edge.distance;
            if (cost_fn != nullptr) {
                if (!cost_fn(edge, context, step_cost) ||
                    !std::isfinite(step_cost) ||
                    step_cost < 0.0) {
                    continue;
                }
            }
            const double candidate = top.cost + step_cost;
            const double* known = dist.search(edge.to);
            if (known == nullptr || candidate < *known) {
                dist.insert(edge.to, candidate);
                parent.insert(edge.to, top.vertex_id);
                pq.insert(DijkstraNode{candidate, edge.to});
            }
        }
    }

    const double* target_dist = dist.search(target_id);
    if (target_dist == nullptr) {
        return result;
    }

    result.found = true;
    result.total_cost = *target_dist;

    int trace = target_id;
    result.path.pushBack(trace);
    while (trace != source_id) {
        const int* prev = parent.search(trace);
        if (prev == nullptr) {
            result.found = false;
            result.total_cost = std::numeric_limits<double>::infinity();
            result.path.clear();
            return result;
        }
        trace = *prev;
        result.path.pushBack(trace);
    }
    result.path.reverse();
    return result;
}

} // namespace

TraversalResult bfs(const Graph& graph, int start_id, bool respect_blocked) {
    if (!graph.hasVertex(start_id)) {
        throw std::invalid_argument("bfs: start_id does not exist in graph");
    }

    TraversalResult result;
    result.start_vertex = start_id;

    const std::size_t table_cap = graph.vertexCount() * 2 + 16;
    HashTable<int, bool> visited(table_cap);
    CircularQueue<int> queue(16, true);

    visited.insert(start_id, true);
    queue.enqueue(start_id);

    while (!queue.empty()) {
        const int current = queue.dequeue();
        result.visit_order.pushBack(current);

        const DynamicArray<EdgeInfo> neighbors = graph.getNeighbors(current);
        for (std::size_t i = 0; i < neighbors.size(); ++i) {
            const EdgeInfo& edge = neighbors[i];
            if (respect_blocked && edge.blocked) {
                continue;
            }
            if (!visited.contains(edge.to)) {
                visited.insert(edge.to, true);
                queue.enqueue(edge.to);
            }
        }
    }

    return result;
}

TraversalResult dfs(const Graph& graph, int start_id, bool respect_blocked) {
    if (!graph.hasVertex(start_id)) {
        throw std::invalid_argument("dfs: start_id does not exist in graph");
    }

    TraversalResult result;
    result.start_vertex = start_id;

    const std::size_t table_cap = graph.vertexCount() * 2 + 16;
    HashTable<int, bool> visited(table_cap);
    DynamicArray<int> stack(16);

    stack.pushBack(start_id);

    while (!stack.empty()) {
        const int current = stack[stack.size() - 1];
        stack.popBack();

        if (visited.contains(current)) {
            continue;
        }
        visited.insert(current, true);
        result.visit_order.pushBack(current);

        const DynamicArray<EdgeInfo> neighbors = graph.getNeighbors(current);
        // Push in reverse adjacency order so the first neighbor is explored first.
        for (std::size_t i = neighbors.size(); i > 0; --i) {
            const EdgeInfo& edge = neighbors[i - 1];
            if (respect_blocked && edge.blocked) {
                continue;
            }
            if (!visited.contains(edge.to)) {
                stack.pushBack(edge.to);
            }
        }
    }

    return result;
}

PathResult dijkstra(const Graph& graph, int source_id, int target_id) {
    return dijkstraCore(graph, source_id, target_id, nullptr, nullptr);
}

PathResult dijkstraWeighted(const Graph& graph,
                            int source_id,
                            int target_id,
                            EdgeCostFn cost_fn,
                            void* context) {
    return dijkstraCore(graph, source_id, target_id, cost_fn, context);
}

} // namespace crowdflow::dsa
