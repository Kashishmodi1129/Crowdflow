#include "simulation/agent.hpp"

#include <cstdint>

namespace crowdflow::sim {

const char* agentStateToString(AgentState state) noexcept {
    switch (state) {
        case AgentState::ARRIVING:
            return "ARRIVING";
        case AgentState::WAITING:
            return "WAITING";
        case AgentState::QUEUED:
            return "QUEUED";
        case AgentState::MOVING:
            return "MOVING";
        case AgentState::SERVICING:
            return "SERVICING";
        case AgentState::EXITING:
            return "EXITING";
        case AgentState::EVACUATING:
            return "EVACUATING";
        case AgentState::COMPLETED:
            return "COMPLETED";
    }
    return "ARRIVING";
}

DeterministicRng::DeterministicRng(std::uint64_t seed) noexcept {
    reseed(seed);
}

void DeterministicRng::reseed(std::uint64_t seed) noexcept {
    // SplitMix64 mixing ensures seed=0 still produces a high-entropy non-zero state.
    std::uint64_t z = seed + 0x9e3779b97f4a7c15ULL;
    z = (z ^ (z >> 30U)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27U)) * 0x94d049bb133111ebULL;
    z = z ^ (z >> 31U);
    state_ = (z == 0) ? 0x9e3779b97f4a7c15ULL : z;
}

std::uint64_t DeterministicRng::nextUInt64() noexcept {
    std::uint64_t x = state_;
    x ^= x >> 12U;
    x ^= x << 25U;
    x ^= x >> 27U;
    state_ = x;
    return x * 0x2545f4914f6cdd1dULL;
}

double DeterministicRng::nextDouble() noexcept {
    // Upper 53 bits mapped into [0.0, 1.0).
    constexpr double kInv2Pow53 = 1.0 / 9007199254740992.0;
    return static_cast<double>(nextUInt64() >> 11U) * kInv2Pow53;
}

int DeterministicRng::nextInt(int min_inclusive, int max_inclusive) noexcept {
    if (max_inclusive <= min_inclusive) {
        return min_inclusive;
    }
    const std::uint64_t span =
        static_cast<std::uint64_t>(max_inclusive - min_inclusive) + 1ULL;
    return min_inclusive + static_cast<int>(nextUInt64() % span);
}

} // namespace crowdflow::sim
