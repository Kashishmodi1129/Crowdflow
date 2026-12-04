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
    bool emergency_only = false;
    std::string status = "OPEN"; // OPEN | CONGESTED | BLOCKED | EMERGENCY_ONLY

    [[nodiscard]] static PathwayState fromEdgeInfo(const dsa::EdgeInfo& edge,
                                                   bool is_emergency_only = false,
                                                   double congested_threshold = 0.65) noexcept {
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
        p.emergency_only = is_emergency_only;
        if (edge.blocked) {
            p.status = "BLOCKED";
        } else if (is_emergency_only) {
            p.status = "EMERGENCY_ONLY";
        } else if (p.load_ratio >= congested_threshold || (edge.capacity > 0 && edge.load >= edge.capacity)) {
            p.status = "CONGESTED";
        } else {
            p.status = "OPEN";
        }
        return p;
    }
};

} // namespace crowdflow::sim
