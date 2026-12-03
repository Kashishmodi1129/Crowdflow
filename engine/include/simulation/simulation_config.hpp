#pragma once

#include <cstdint>
#include <string>

namespace crowdflow::sim {

enum class VenueTemplateType {
    STADIUM,
    COLLEGE_FEST,
    CONCERT,
    RELIGIOUS_GATHERING,
    EXHIBITION_CONVENTION,
    LARGE_PUBLIC_EVENT
};

enum class ScenarioType {
    NORMAL_CROWD,
    PEAK_HOUR_RUSH,
    QUEUE_OVERLOAD,
    STALL_CLOSURE,
    SUDDEN_CROWD_SURGE,
    BLOCKED_PATHWAY,
    EMERGENCY_EVACUATION,
    CUSTOM
};

enum class SimulationStatus {
    CREATED,
    RUNNING,
    PAUSED,
    COMPLETED
};

[[nodiscard]] const char* venueTemplateToString(VenueTemplateType type) noexcept;
[[nodiscard]] bool parseVenueTemplate(const std::string& text, VenueTemplateType& out) noexcept;

[[nodiscard]] const char* scenarioTypeToString(ScenarioType type) noexcept;
[[nodiscard]] bool parseScenarioType(const std::string& text, ScenarioType& out) noexcept;

[[nodiscard]] const char* simulationStatusToString(SimulationStatus status) noexcept;

/**
 * Full configuration for a deterministic simulation session.
 */
struct SimulationConfig {
    std::string simulation_id = "sim-1";
    VenueTemplateType venue_template = VenueTemplateType::COLLEGE_FEST;
    ScenarioType scenario = ScenarioType::NORMAL_CROWD;

    int total_population = 120;
    double arrival_rate = 18.0;          // Visitors arriving per simulation minute.
    double service_rate = 0.0;           // <= 0 keeps venue template defaults; > 0 overrides service zones.
    double duration_seconds = 300.0;     // Simulated horizon in seconds.
    double tick_interval_seconds = 1.0;  // Discrete tick step in seconds.
    std::uint64_t random_seed = 42;

    int selected_zone_id = -1;           // Target zone for STALL_CLOSURE or SUDDEN_CROWD_SURGE.
    int blocked_pathway_from = -1;       // Edge endpoint for BLOCKED_PATHWAY.
    int blocked_pathway_to = -1;

    double surge_multiplier = 2.5;
    double surge_start_time = 20.0;
    double surge_end_time = 80.0;

    // API playback pacing hint; never alters deterministic simulation outputs.
    double simulation_speed = 1.0;
};

} // namespace crowdflow::sim
