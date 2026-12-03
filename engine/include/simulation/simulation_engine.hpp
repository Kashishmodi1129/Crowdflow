#pragma once

#include "common/dynamic_array.hpp"
#include "graph/graph.hpp"
#include "hash_table/hash_table.hpp"
#include "simulation/agent.hpp"
#include "simulation/simulation_config.hpp"
#include "simulation/simulation_state.hpp"
#include "simulation/venue_template.hpp"
#include "simulation/zone_state.hpp"

#include <string>

namespace crowdflow::sim {

/**
 * Deterministic discrete-time crowd simulation engine built directly on top of
 * Phase 1 custom DSA structures (Graph, CircularQueue, HashTable, DynamicArray, Dijkstra).
 *
 * Units:
 * - Coordinates and distances: meters (m)
 * - Simulation time and wait times: seconds (s)
 * - Desired speeds: meters per second (m/s)
 * - Arrival and service rates: agents per simulation minute (agents/min)
 */
class SimulationEngine {
public:
    SimulationEngine() = default;

    bool create(const SimulationConfig& config, std::string& error_message);
    bool start(std::string& error_message);
    bool pause(std::string& error_message);
    bool resume(std::string& error_message);
    bool step(int ticks, std::string& error_message);
    bool reset(std::string& error_message);
    void destroy() noexcept;

    [[nodiscard]] bool isInitialized() const noexcept { return initialized_; }
    [[nodiscard]] SimulationStatus status() const noexcept { return status_; }
    [[nodiscard]] const SimulationConfig& config() const noexcept { return config_; }
    [[nodiscard]] double simulationTime() const noexcept { return simulation_time_; }
    [[nodiscard]] int elapsedTicks() const noexcept { return elapsed_ticks_; }

    [[nodiscard]] SimulationStateSnapshot getStateSnapshot() const;
    [[nodiscard]] SimulationResults getFinalResults() const;

    // Inspection helpers for tests and demos.
    [[nodiscard]] const ZoneState* findZone(int zone_id) const noexcept;
    [[nodiscard]] const Agent* findAgent(int agent_id) const noexcept;
    [[nodiscard]] const dsa::Graph& graph() const noexcept { return graph_; }

private:
    bool initializeFromConfig(const SimulationConfig& config, std::string& error_message);
    void applyScenarioSetup();
    void advanceOneTick();

    void processArrivals(double dt_seconds);
    void updateMovingAgents(double dt_seconds);
    void dispatchZoneAgents();
    void processServiceZones(double dt_seconds);
    void updateZoneStatusesAndEvents();
    void checkCompletion();

    [[nodiscard]] int selectEntranceZoneId();
    [[nodiscard]] int selectInitialDestinationZoneId(int entrance_id);
    [[nodiscard]] int selectFallbackServiceZoneId(int excluded_zone_id);
    [[nodiscard]] int selectNearestReachableExit(int from_zone_id, double& out_cost) const;
    bool planRouteForAgent(Agent& agent, int target_zone_id);
    void redirectAgentsFromClosedZone(int closed_zone_id);
    void triggerEmergencyEvacuation();

    ZoneState* getMutableZone(int zone_id) noexcept;
    const ZoneState* getZone(int zone_id) const noexcept;

    bool initialized_ = false;
    SimulationConfig config_{};
    SimulationStatus status_ = SimulationStatus::CREATED;
    double simulation_time_ = 0.0;
    int elapsed_ticks_ = 0;

    DeterministicRng rng_{42};
    double arrival_accumulator_ = 0.0;
    int next_agent_id_ = 1;
    int completed_agents_count_ = 0;
    int congestion_events_ = 0;
    double total_completed_wait_time_ = 0.0;
    int wait_sample_count_ = 0;
    double max_zone_occupancy_ratio_seen_ = 0.0;

    dsa::Graph graph_;
    dsa::DynamicArray<ZoneState> zones_;
    dsa::HashTable<int, std::size_t> zone_index_;

    dsa::DynamicArray<Agent> agents_;
    dsa::HashTable<int, std::size_t> agent_index_;

    // Cached zone ID pools for fast deterministic selection.
    dsa::DynamicArray<int> entrance_ids_;
    dsa::DynamicArray<int> exit_ids_;
    dsa::DynamicArray<int> activity_ids_;
};

} // namespace crowdflow::sim
