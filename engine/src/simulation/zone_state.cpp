#include "simulation/zone_state.hpp"

#include <algorithm>
#include <stdexcept>

namespace crowdflow::sim {

const char* simZoneTypeToString(SimZoneType type) noexcept {
    switch (type) {
        case SimZoneType::ENTRANCE:
            return "ENTRANCE";
        case SimZoneType::EXIT:
            return "EXIT";
        case SimZoneType::EMERGENCY_EXIT:
            return "EMERGENCY_EXIT";
        case SimZoneType::FOOD_STALL:
            return "FOOD_STALL";
        case SimZoneType::TICKET_COUNTER:
            return "TICKET_COUNTER";
        case SimZoneType::SECURITY_CHECK:
            return "SECURITY_CHECK";
        case SimZoneType::STAGE:
            return "STAGE";
        case SimZoneType::ARENA:
            return "ARENA";
        case SimZoneType::WASHROOM:
            return "WASHROOM";
        case SimZoneType::MEDICAL:
            return "MEDICAL";
        case SimZoneType::CORRIDOR:
            return "CORRIDOR";
        case SimZoneType::GENERAL:
            return "GENERAL";
        case SimZoneType::RELIGIOUS_CONGREGATION:
            return "RELIGIOUS_CONGREGATION";
        case SimZoneType::EXHIBITION_BOOTH:
            return "EXHIBITION_BOOTH";
    }
    return "GENERAL";
}

const char* zoneStatusToString(ZoneStatus status) noexcept {
    switch (status) {
        case ZoneStatus::OPEN:
            return "OPEN";
        case ZoneStatus::CONGESTED:
            return "CONGESTED";
        case ZoneStatus::OVERLOADED:
            return "OVERLOADED";
        case ZoneStatus::CLOSED:
            return "CLOSED";
    }
    return "OPEN";
}

dsa::ZoneType toGraphZoneType(SimZoneType type) noexcept {
    switch (type) {
        case SimZoneType::ENTRANCE:
            return dsa::ZoneType::Entrance;
        case SimZoneType::EXIT:
            return dsa::ZoneType::Exit;
        case SimZoneType::EMERGENCY_EXIT:
            return dsa::ZoneType::EmergencyExit;
        case SimZoneType::FOOD_STALL:
            return dsa::ZoneType::FoodStall;
        case SimZoneType::TICKET_COUNTER:
            return dsa::ZoneType::TicketCounter;
        case SimZoneType::SECURITY_CHECK:
            return dsa::ZoneType::SecurityCheck;
        case SimZoneType::STAGE:
        case SimZoneType::ARENA:
        case SimZoneType::RELIGIOUS_CONGREGATION:
            return dsa::ZoneType::Stage;
        case SimZoneType::WASHROOM:
            return dsa::ZoneType::Washroom;
        case SimZoneType::MEDICAL:
            return dsa::ZoneType::MedicalBooth;
        case SimZoneType::CORRIDOR:
            return dsa::ZoneType::Junction;
        case SimZoneType::GENERAL:
        case SimZoneType::EXHIBITION_BOOTH:
            return dsa::ZoneType::Generic;
    }
    return dsa::ZoneType::Generic;
}

bool ZoneState::isExitZone() const noexcept {
    return zone_type == SimZoneType::EXIT || zone_type == SimZoneType::EMERGENCY_EXIT;
}

bool ZoneState::isServiceZone() const noexcept {
    return service_rate > 0.0 && !isExitZone();
}

int ZoneState::currentQueueLength() const noexcept {
    return static_cast<int>(queue.size());
}

double ZoneState::occupancyRatio() const noexcept {
    if (max_capacity <= 0) {
        return 0.0;
    }
    return static_cast<double>(current_occupancy) / static_cast<double>(max_capacity);
}

double ZoneState::averageWaitTime() const noexcept {
    if (wait_sample_count == 0) {
        return 0.0;
    }
    return total_wait_time / static_cast<double>(wait_sample_count);
}

bool ZoneState::enqueueAgent(int agent_id) {
    if (closed) {
        return false;
    }
    return queue.tryEnqueue(agent_id);
}

bool ZoneState::dequeueAgent(int& out_agent_id) {
    if (queue.empty()) {
        return false;
    }
    out_agent_id = queue.dequeue();
    return true;
}

void ZoneState::resetRuntimeState(std::size_t new_queue_capacity) {
    const std::size_t safe_cap = std::max<std::size_t>(1, new_queue_capacity);
    queue = dsa::CircularQueue<int>(safe_cap, false);
    queue_capacity = static_cast<int>(safe_cap);
    current_occupancy = 0;
    service_accumulator = 0.0;
    completed_service_count = 0;
    total_wait_time = 0.0;
    wait_sample_count = 0;
    closed = false;
    hazardous = false;
    arrivals_restricted = false;
    redirect_target_zone_id = -1;
    status = ZoneStatus::OPEN;
    inflow_count_step = 0;
    outflow_count_step = 0;
    inflow_rate_per_min = 0.0;
    outflow_rate_per_min = 0.0;
    prev_occupancy = 0;
    occupancy_growth_rate_per_min = 0.0;
    prev_queue_length = 0;
    queue_growth_rate_per_min = 0.0;
    overflow_events = 0;
    time_above_warning_s = 0.0;
    had_nonempty_population = false;
    cleared_after_evac = false;
    clear_time_s = -1.0;
}

void ZoneState::updateStatus() noexcept {
    if (closed || hazardous) {
        status = ZoneStatus::CLOSED;
        return;
    }
    const double occ_ratio = occupancyRatio();
    const double q_ratio =
        queue_capacity > 0
            ? static_cast<double>(queue.size()) / static_cast<double>(queue_capacity)
            : 0.0;
    if (occ_ratio >= 1.0 || (queue_capacity > 0 && queue.full())) {
        status = ZoneStatus::OVERLOADED;
    } else if (occ_ratio >= 0.75 || q_ratio >= 0.75) {
        status = ZoneStatus::CONGESTED;
    } else {
        status = ZoneStatus::OPEN;
    }
}

} // namespace crowdflow::sim
