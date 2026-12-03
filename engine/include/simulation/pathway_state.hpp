#pragma once

#include "graph/graph.hpp"

namespace crowdflow::sim {

/**
 * Snapshot view of a directed pathway edge synchronized with dsa::Graph.
 */
struct PathwayState {
    int from = -1;
    int to = -1;
    double distance = 0.0;
    int capacity = 0;
    int current_load = 0;
    double load_ratio = 0.0;
    bool blocked = false;

    [[nodiscard]] static PathwayState fromEdgeInfo(const dsa::EdgeInfo& edge) noexcept {
        PathwayState p;
        p.from = edge.from;
        p.to = edge.to;
        p.distance = edge.distance;
        p.capacity = edge.capacity;
        p.current_load = edge.load;
        p.load_ratio = edge.capacity > 0
                           ? static_cast<double>(edge.load) / static_cast<double>(edge.capacity)
                           : 0.0;
        p.blocked = edge.blocked;
        return p;
    }
};

} // namespace crowdflow::sim
