#pragma once

#include "common/dynamic_array.hpp"
#include "simulation/agent.hpp"
#include "simulation/intelligence_types.hpp"
#include "simulation/pathway_state.hpp"
#include "simulation/simulation_config.hpp"
#include "simulation/zone_state.hpp"

#include <cstdint>
#include <string>

namespace crowdflow::sim {

inline constexpr const char* kSnapshotSchemaVersion = "2.0.0";

struct AgentSnapshot {
    int id = -1;
    int current_zone_id = -1;
    int destination_zone_id = -1;
    std::string agent_state;
    int pathway_from = -1;
    int pathway_to = -1;
    double movement_progress = 0.0;
    int priority = 0;
    double x = 0.0;
    double y = 0.0;
    double heading = 0.0; // Radians in [ -pi, pi ], 0 = +X.
};

struct ZoneSnapshot {
    int id = -1;
    std::string name;
    std::string zone_type;
    double x = 0.0;
    double y = 0.0;
    int capacity = 0;
    int occupancy = 0;
    double occupancy_ratio = 0.0;
    int queue_length = 0;
    double average_wait_time = 0.0;
    double service_rate = 0.0;
    std::string status;
};

struct SimulationMetrics {
    int total_agents = 0;       // Configured population target.
    int spawned_agents = 0;     // Total agents created so far.
    int active_agents = 0;      // Agents currently inside venue or travelling.
    int completed_agents = 0;   // Agents that reached an exit and completed.
    int total_waiting = 0;      // Agents in QUEUED or WAITING state.
    double average_wait_time = 0.0; // Seconds across all completed/dequeued waits.
    double maximum_zone_occupancy_ratio = 0.0;
    double throughput = 0.0;    // Completed agents per simulated minute.
    int congestion_events = 0;  // Cumulative congested/overloaded/spillover detections.
};

struct SimulationStateSnapshot {
    std::string schema_version = kSnapshotSchemaVersion;
    std::string simulation_id;
    std::string simulation_status;
    double simulation_time = 0.0;
    int elapsed_ticks = 0;
    std::string venue_template;
    std::string scenario;
    std::uint64_t random_seed = 42;

    dsa::DynamicArray<AgentSnapshot> agents;
    dsa::DynamicArray<ZoneSnapshot> zones;
    dsa::DynamicArray<PathwayState> pathways;
    SimulationMetrics metrics{};
    IntelligenceSnapshot intelligence{};
};

struct SimulationResults {
    std::string schema_version = kSnapshotSchemaVersion;
    std::string simulation_id;
    std::string simulation_status;
    std::string venue_template;
    std::string scenario;
    std::uint64_t random_seed = 42;
    double simulation_time = 0.0;
    int elapsed_ticks = 0;
    bool completed = false;
    SimulationMetrics metrics{};
    dsa::DynamicArray<ZoneSnapshot> zones;
    IntelligenceSnapshot intelligence{};
};

} // namespace crowdflow::sim
