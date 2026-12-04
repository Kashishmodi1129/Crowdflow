#pragma once

#include "common/dynamic_array.hpp"

#include <cstdint>
#include <string>

namespace crowdflow::sim {

/**
 * Lifecycle state of an individual simulated person.
 */
enum class AgentState {
    ARRIVING,
    WAITING,
    QUEUED,
    MOVING,
    SERVICING,
    EXITING,
    EVACUATING,
    COMPLETED
};

[[nodiscard]] const char* agentStateToString(AgentState state) noexcept;

/**
 * Deterministic SplitMix64 + Xorshift64* PRNG for cross-platform reproducible simulations.
 */
class DeterministicRng {
public:
    explicit DeterministicRng(std::uint64_t seed = 42) noexcept;

    void reseed(std::uint64_t seed) noexcept;
    [[nodiscard]] std::uint64_t nextUInt64() noexcept;
    [[nodiscard]] double nextDouble() noexcept;
    [[nodiscard]] int nextInt(int min_inclusive, int max_inclusive) noexcept;

private:
    std::uint64_t state_ = 0;
};

/**
 * Represents one simulated visitor inside the venue graph.
 */
struct Agent {
    int id = -1;
    int current_zone_id = -1;
    int destination_zone_id = -1;
    int final_goal_zone_id = -1;

    // Non-negative when moving along an edge; -1 when inside a zone.
    int pathway_from = -1;
    int pathway_to = -1;
    double movement_progress = 0.0; // Normalized [0.0, 1.0] along active pathway.

    double desired_speed = 1.4; // Meters per simulated second.
    int priority = 0;
    AgentState state = AgentState::ARRIVING;

    double wait_start_time = 0.0;
    double accumulated_wait_time = 0.0;
    double dwell_remaining_seconds = 0.0;
    bool has_visited_activity = false;

    double evacuation_start_time = -1.0;
    double evacuation_end_time = -1.0;
    int last_reroute_tick = -100;
    double last_effective_speed = 0.0;
    bool stranded = false;

    dsa::DynamicArray<int> planned_route;
    std::size_t route_cursor = 0;
};

} // namespace crowdflow::sim
