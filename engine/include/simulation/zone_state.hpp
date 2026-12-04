#pragma once

#include "graph/graph.hpp"
#include "queue/circular_queue.hpp"

#include <string>

namespace crowdflow::sim {

/**
 * Extended Phase 2 zone categories covering all six venue templates.
 */
enum class SimZoneType {
    ENTRANCE,
    EXIT,
    EMERGENCY_EXIT,
    FOOD_STALL,
    TICKET_COUNTER,
    SECURITY_CHECK,
    STAGE,
    ARENA,
    WASHROOM,
    MEDICAL,
    CORRIDOR,
    GENERAL,
    RELIGIOUS_CONGREGATION,
    EXHIBITION_BOOTH
};

enum class ZoneStatus {
    OPEN,
    CONGESTED,
    OVERLOADED,
    CLOSED
};

[[nodiscard]] const char* simZoneTypeToString(SimZoneType type) noexcept;
[[nodiscard]] const char* zoneStatusToString(ZoneStatus status) noexcept;
[[nodiscard]] dsa::ZoneType toGraphZoneType(SimZoneType type) noexcept;

/**
 * Live state and service queue for a single venue zone.
 */
struct ZoneState {
    int id = -1;
    std::string name;
    SimZoneType zone_type = SimZoneType::GENERAL;
    double x = 0.0;
    double y = 0.0;

    int max_capacity = 100;
    int current_occupancy = 0;
    int queue_capacity = 100;

    double arrival_rate = 0.0;  // Scheduled arrivals per simulation minute (for entry/surge zones).
    double service_rate = 0.0;  // Visitors served per simulation minute (0 = non-service zone).
    double service_accumulator = 0.0;

    bool closed = false;
    bool hazardous = false;
    bool arrivals_restricted = false;
    int redirect_target_zone_id = -1;
    ZoneStatus status = ZoneStatus::OPEN;

    dsa::CircularQueue<int> queue{16, false};

    int completed_service_count = 0;
    double total_wait_time = 0.0;
    int wait_sample_count = 0;

    // Rolling flow & congestion telemetry (Phase 5).
    int inflow_count_step = 0;
    int outflow_count_step = 0;
    double inflow_rate_per_min = 0.0;
    double outflow_rate_per_min = 0.0;
    int prev_occupancy = 0;
    double occupancy_growth_rate_per_min = 0.0;
    int prev_queue_length = 0;
    double queue_growth_rate_per_min = 0.0;
    int overflow_events = 0;
    double time_above_warning_s = 0.0;
    bool had_nonempty_population = false;
    bool cleared_after_evac = false;
    double clear_time_s = -1.0;

    [[nodiscard]] bool isExitZone() const noexcept;
    [[nodiscard]] bool isServiceZone() const noexcept;
    [[nodiscard]] int currentQueueLength() const noexcept;
    [[nodiscard]] double occupancyRatio() const noexcept;
    [[nodiscard]] double averageWaitTime() const noexcept;

    bool enqueueAgent(int agent_id);
    bool dequeueAgent(int& out_agent_id);
    void resetRuntimeState(std::size_t new_queue_capacity);
    void updateStatus() noexcept;
};

} // namespace crowdflow::sim
