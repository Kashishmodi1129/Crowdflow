#pragma once

#include "common/dynamic_array.hpp"
#include "graph/graph.hpp"
#include "hash_table/hash_table.hpp"
#include "simulation/agent.hpp"
#include "simulation/intelligence_types.hpp"
#include "simulation/simulation_config.hpp"
#include "simulation/simulation_state.hpp"
#include "simulation/venue_template.hpp"
#include "simulation/zone_state.hpp"

#include <cstdint>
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
    [[nodiscard]] IntelligenceSnapshot getIntelligenceSnapshot() const;
    [[nodiscard]] EvacuationReport getEvacuationReport() const;

    // Phase 5 operational controls (all authoritative mutations occur inside C++).
    bool setPathwayBlocked(int from_zone,
                           int to_zone,
                           bool blocked,
                           bool bidirectional,
                           bool emergency_only,
                           const std::string& source,
                           std::string& error_message);
    bool recalculateAdaptiveRoutes(const std::string& trigger_reason, std::string& error_message);
    bool applyQueueRecommendation(const std::string& recommendation_id, std::string& error_message);
    bool triggerEmergency(const std::string& emergency_type,
                          int affected_zone_id,
                          bool begin_immediately,
                          std::string& error_message);
    bool beginEvacuation(std::string& error_message);
    bool resetEmergency(std::string& error_message);
    void setDensityThresholds(const DensityThresholds& thresholds) noexcept {
        thresholds_ = thresholds;
    }
    void setRouteCostModel(const RouteCostModel& model) noexcept {
        route_cost_model_ = model;
    }
    [[nodiscard]] bool isEdgeEmergencyOnly(int from_zone, int to_zone) const noexcept;

    // Inspection helpers for tests and demos.
    [[nodiscard]] const ZoneState* findZone(int zone_id) const noexcept;
    [[nodiscard]] const Agent* findAgent(int agent_id) const noexcept;
    [[nodiscard]] const dsa::Graph& graph() const noexcept { return graph_; }

private:
    struct AlertTracker {
        int consecutive_ticks = 0;
        int cooldown_remaining = 0;
        bool active = false;
        std::size_t record_index = 0;
    };

    bool initializeFromConfig(const SimulationConfig& config, std::string& error_message);
    void applyScenarioSetup();
    void advanceOneTick();

    void processArrivals(double dt_seconds);
    void updateMovingAgents(double dt_seconds);
    void dispatchZoneAgents();
    void processServiceZones(double dt_seconds);
    void updateZoneStatusesAndEvents();
    void checkCompletion();

    // Phase 5 intelligence pipeline (implemented in simulation_intelligence.cpp).
    void resetIntelligenceState();
    void updateFlowAndTrendTelemetry(double dt_seconds);
    void updateCongestionDetection(double dt_seconds);
    void evaluateZoneAlert(const std::string& key,
                           const ZoneState& z,
                           bool triggered,
                           const std::string& severity,
                           const std::string& reason_code,
                           const std::string& explanation,
                           const std::string& response,
                           double score);
    void evaluatePathwayAlert(const std::string& key,
                              const dsa::EdgeInfo& edge,
                              bool triggered,
                              const std::string& severity,
                              const std::string& reason_code,
                              const std::string& explanation,
                              const std::string& response,
                              double score);
    void resolveAlertByKey(const std::string& key);
    void updateAdaptiveRouting(const std::string& trigger_reason, bool force_recalc);
    void refreshQueueRecommendations();
    void updateZoneClearanceTracking();

    [[nodiscard]] int selectEntranceZoneId();
    [[nodiscard]] int selectInitialDestinationZoneId(int entrance_id);
    [[nodiscard]] int selectFallbackServiceZoneId(int excluded_zone_id);
    [[nodiscard]] int selectNearestReachableExit(int from_zone_id, double& out_cost) const;
    [[nodiscard]] int selectBalancedEvacuationExit(
        int from_zone_id,
        int priority,
        const dsa::HashTable<int, int>& assigned_counts,
        double& out_cost) const;
    bool planRouteForAgent(Agent& agent, int target_zone_id, bool use_adaptive = false);
    [[nodiscard]] double computeRouteCost(const dsa::DynamicArray<int>& route, int priority) const;
    [[nodiscard]] double computeRouteDistance(const dsa::DynamicArray<int>& route) const;
    void redirectAgentsFromClosedZone(int closed_zone_id);
    void triggerEmergencyEvacuation();

    [[nodiscard]] static std::uint64_t encodeEdgeKey(int from_zone, int to_zone) noexcept;
    [[nodiscard]] dsa::DynamicArray<SpatialDensityCell> buildSpatialDensityGrid() const;
    [[nodiscard]] dsa::DynamicArray<ZoneAnalyticsSnapshot> buildZoneAnalytics() const;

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

    // Phase 5 intelligence & evacuation state.
    DensityThresholds thresholds_{};
    RouteCostModel route_cost_model_{};
    dsa::HashTable<std::uint64_t, bool> emergency_only_edges_;
    dsa::HashTable<std::string, AlertTracker> alert_trackers_;
    dsa::DynamicArray<CongestionEventRecord> congestion_records_;
    dsa::DynamicArray<RoutingDecisionRecord> routing_decisions_;
    dsa::DynamicArray<ObstructionEventRecord> obstruction_events_;
    dsa::DynamicArray<QueueRecommendation> queue_recommendations_;
    dsa::DynamicArray<DensityTrendSample> density_trends_;
    dsa::HashTable<std::string, bool> applied_recommendations_;

    int next_alert_seq_ = 1;
    int next_routing_seq_ = 1;
    int next_obstruction_seq_ = 1;
    bool congestion_detected_since_recalc_ = false;

    EmergencyStateSnapshot emergency_state_{};
    ScenarioType pre_emergency_scenario_ = ScenarioType::NORMAL_CROWD;
    double pre_emergency_arrival_rate_ = 18.0;
};

} // namespace crowdflow::sim
