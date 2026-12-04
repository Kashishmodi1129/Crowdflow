#pragma once

#include "common/dynamic_array.hpp"
#include "simulation/pathway_state.hpp"

#include <string>

namespace crowdflow::sim {

struct DensityThresholds {
    double elevated_ratio = 0.40;
    double high_ratio = 0.75;
    double critical_ratio = 0.95;
    double pathway_congested_ratio = 0.65;
    double slow_speed_ratio = 0.65;
    double recovery_hysteresis = 0.10;
    int persistence_ticks = 2;
    int alert_cooldown_ticks = 6;
};

struct RouteCostModel {
    double distance_weight = 1.0;
    double congestion_weight = 28.0;
    double capacity_weight = 40.0;
    double zone_occupancy_weight = 22.0;
    double safety_penalty = 1000.0;
    double reroute_improvement_threshold = 0.12;
    int reroute_cooldown_ticks = 4;
    int recalc_interval_ticks = 3;
    bool allow_emergency_over_capacity = false;
};

struct ZoneAnalyticsSnapshot {
    int zone_id = -1;
    std::string name;
    std::string zone_type;
    int current_population = 0;
    int max_capacity = 0;
    double occupancy_pct = 0.0;
    bool density_available = false;
    double density_per_sqm = -1.0; // Unspecified template floor area => unavailable (-1 -> null).
    double average_speed_mps = 0.0;
    double inflow_rate_per_min = 0.0;
    double outflow_rate_per_min = 0.0;
    int queue_length = 0;
    int queue_capacity = 0;
    double estimated_wait_time_s = -1.0; // -1 when service_rate <= 0.
    double queue_growth_rate_per_min = 0.0;
    int queue_overflow_count = 0;
    double congestion_score = 0.0; // 0..100 composite indicator.
    double time_above_warning_s = 0.0;
    std::string density_level = "NORMAL"; // NORMAL | ELEVATED | HIGH | CRITICAL | CLOSED
    bool hazardous = false;
    bool arrivals_restricted = false;
    bool nearby_pathway_interference = false;
};

struct SpatialDensityCell {
    int col = 0;
    int row = 0;
    double x = 0.0;
    double y = 0.0;
    double width_m = 0.0;
    double height_m = 0.0;
    int agent_count = 0;
    double avg_speed_mps = 0.0;
    double modeled_density_per_sqm = 0.0; // Grid coordinate-space density estimate.
    double intensity = 0.0;               // Normalized [0, 1].
    std::string level = "NORMAL";
};

struct DensityTrendSample {
    int tick = 0;
    double simulation_time = 0.0;
    double peak_occupancy_pct = 0.0;
    double mean_occupancy_pct = 0.0;
    int active_agents = 0;
    int total_waiting = 0;
    int highest_density_zone_id = -1;
    std::string highest_density_zone_name;
};

struct CongestionEventRecord {
    std::string event_id;
    std::string venue_id;
    std::string entity_type = "ZONE"; // ZONE | PATHWAY
    int entity_id = -1;
    int pathway_from = -1;
    int pathway_to = -1;
    std::string entity_name;
    std::string severity = "WARNING"; // INFO | WARNING | HIGH | CRITICAL
    double detection_time = 0.0;
    int detection_tick = 0;
    std::string reason_code;
    std::string reason_explanation;
    std::string recommended_response;
    std::string resolution_status = "ACTIVE"; // ACTIVE | RESOLVED
    double resolved_time = -1.0;

    double occupancy_pct = 0.0;
    double load_pct = 0.0;
    int queue_length = 0;
    double average_speed_mps = 0.0;
    double inflow_rate = 0.0;
    double outflow_rate = 0.0;
    double congestion_score = 0.0;
};

struct RoutingDecisionRecord {
    std::string decision_id;
    int tick = 0;
    double simulation_time = 0.0;
    std::string trigger_reason;
    int agent_count_affected = 0;
    int from_zone_id = -1;
    int to_zone_id = -1;
    dsa::DynamicArray<int> original_route;
    dsa::DynamicArray<int> new_route;
    double original_distance = 0.0;
    double new_distance = 0.0;
    double distance_diff = 0.0;
    double original_cost = 0.0;
    double new_cost = 0.0;
    double estimated_time_diff_s = 0.0;
    double expected_congestion_relief_pct = 0.0;
    std::string expected_congestion_relief_note;
    bool is_estimate = true;
};

struct ObstructionEventRecord {
    std::string event_id;
    int tick = 0;
    double simulation_time = 0.0;
    int from_zone_id = -1;
    int to_zone_id = -1;
    std::string action = "BLOCKED"; // BLOCKED | UNBLOCKED | EMERGENCY_ONLY
    std::string source = "MANUAL";  // MANUAL | SCENARIO | EMERGENCY
    int affected_agents = 0;
    int rerouted_agents = 0;
    int stranded_agents = 0;
};

struct QueueRecommendation {
    std::string recommendation_id;
    int zone_id = -1;
    std::string zone_name;
    std::string action_type; // REDIRECT_TO_LESS_CONGESTED_POINT | RESTRICT_NEW_ARRIVALS | INCREASE_SERVICE_CAPACITY_ADVISORY
    int target_zone_id = -1;
    std::string target_zone_name;
    std::string reason;
    double estimated_wait_reduction_s = -1.0;
    bool actionable_in_engine = false;
    bool requires_confirmation = true;
    bool applied = false;
};

struct ExitAllocationSummary {
    int exit_id = -1;
    std::string exit_name;
    std::string exit_type;
    int capacity = 0;
    int current_occupancy = 0;
    double utilization_pct = 0.0;
    int assigned_agents = 0;
    int evacuated_agents = 0;
    bool reachable = true;
    bool blocked = false;
};

struct ZoneClearanceRecord {
    int zone_id = -1;
    std::string zone_name;
    int remaining_agents = 0;
    bool cleared = false;
    double clear_time_s = -1.0; // -1 => null when still occupied.
};

struct EmergencyStateSnapshot {
    bool triggered = false;
    bool active = false;
    bool paused = false;
    std::string emergency_type = "NONE"; // NONE | FIRE_HAZARD | CROWD_SURGE | CRITICAL_OVERCROWDING | BLOCKED_PRIMARY_EXIT | MULTIPLE_BLOCKED_PATHWAYS | CUSTOM
    int affected_zone_id = -1;
    std::string affected_zone_name;
    double trigger_time = 0.0;
    int trigger_tick = 0;
    dsa::DynamicArray<int> hazardous_zone_ids;
    dsa::DynamicArray<int> blocked_exit_ids;
    int stranded_agents = 0;
    dsa::DynamicArray<int> stranded_agent_ids;
    int route_changes_count = 0;
};

struct EvacuationReport {
    std::string simulation_id;
    std::string venue_template;
    EmergencyStateSnapshot emergency;
    int total_agents = 0;
    int evacuated_agents = 0;
    int agents_remaining = 0;
    int stranded_agents = 0;
    double completion_pct = 0.0;
    double average_evacuation_time_s = -1.0; // -1 => null when 0 evacuated.
    double max_evacuation_time_s = -1.0;     // -1 => null when 0 evacuated.
    dsa::DynamicArray<ExitAllocationSummary> exit_distribution;
    dsa::DynamicArray<ZoneAnalyticsSnapshot> congestion_hotspots;
    dsa::DynamicArray<PathwayState> blocked_pathways;
    int route_changes_count = 0;
    dsa::DynamicArray<ZoneClearanceRecord> zone_clearance_times;
    std::string disclaimer =
        "Simulation decision-support model only; estimates depend on template capacities and walking speeds and do not guarantee real-world life safety.";
    std::string assumptions =
        "Assumes deterministic discrete ticks, nominal corridor capacities, single-file edge speed limits, and no external emergency responder intervention.";
};

struct IntelligenceSnapshot {
    DensityThresholds thresholds{};
    RouteCostModel route_cost_model{};
    int highest_density_zone_id = -1;
    std::string highest_density_zone_name;
    double peak_zone_occupancy_pct = 0.0;
    dsa::DynamicArray<ZoneAnalyticsSnapshot> zone_analytics;
    dsa::DynamicArray<SpatialDensityCell> density_grid;
    dsa::DynamicArray<DensityTrendSample> density_trends;
    dsa::DynamicArray<CongestionEventRecord> congestion_events;
    dsa::DynamicArray<RoutingDecisionRecord> routing_decisions;
    dsa::DynamicArray<ObstructionEventRecord> obstruction_events;
    dsa::DynamicArray<QueueRecommendation> queue_recommendations;
    EmergencyStateSnapshot emergency{};
};

} // namespace crowdflow::sim
