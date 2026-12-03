#include "simulation/agent.hpp"
#include "simulation/zone_state.hpp"
#include "test_framework.hpp"

#include <string>

using namespace crowdflow::sim;

namespace {

void testAgentInitializationAndStates() {
    Agent a;
    CF_ASSERT_EQ(a.id, -1);
    CF_ASSERT_EQ(a.state, AgentState::ARRIVING);
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::ARRIVING)), std::string("ARRIVING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::WAITING)), std::string("WAITING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::QUEUED)), std::string("QUEUED"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::MOVING)), std::string("MOVING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::SERVICING)), std::string("SERVICING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::EXITING)), std::string("EXITING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::EVACUATING)),
                 std::string("EVACUATING"));
    CF_ASSERT_EQ(std::string(agentStateToString(AgentState::COMPLETED)), std::string("COMPLETED"));

    a.id = 7;
    a.current_zone_id = 1;
    a.destination_zone_id = 3;
    a.state = AgentState::MOVING;
    a.pathway_from = 1;
    a.pathway_to = 2;
    a.movement_progress = 0.5;
    CF_ASSERT_EQ(a.id, 7);
    CF_ASSERT_NEAR(a.movement_progress, 0.5, 1e-9);
}

void testDeterministicRngReproducibility() {
    DeterministicRng rng1(12345);
    DeterministicRng rng2(12345);
    DeterministicRng rng3(99999);

    bool differs_from_other_seed = false;
    for (int i = 0; i < 20; ++i) {
        const std::uint64_t v1 = rng1.nextUInt64();
        const std::uint64_t v2 = rng2.nextUInt64();
        const std::uint64_t v3 = rng3.nextUInt64();
        CF_ASSERT_EQ(v1, v2);
        if (v1 != v3) {
            differs_from_other_seed = true;
        }
        const double d = rng1.nextDouble();
        CF_ASSERT_TRUE(d >= 0.0 && d < 1.0);
        CF_ASSERT_NEAR(d, rng2.nextDouble(), 1e-12);
        const int r = rng1.nextInt(1, 5);
        CF_ASSERT_TRUE(r >= 1 && r <= 5);
        CF_ASSERT_EQ(r, rng2.nextInt(1, 5));
    }
    CF_ASSERT_TRUE(differs_from_other_seed);
}

void testZoneQueueAndStatusTransitions() {
    ZoneState z;
    z.id = 3;
    z.name = "Food Stall A";
    z.zone_type = SimZoneType::FOOD_STALL;
    z.max_capacity = 4;
    z.service_rate = 5.0;
    z.resetRuntimeState(3);

    CF_ASSERT_TRUE(z.isServiceZone());
    CF_ASSERT_FALSE(z.isExitZone());
    CF_ASSERT_TRUE(z.enqueueAgent(101));
    CF_ASSERT_TRUE(z.enqueueAgent(102));
    CF_ASSERT_TRUE(z.enqueueAgent(103));
    CF_ASSERT_FALSE(z.enqueueAgent(104)); // Bounded queue full.
    CF_ASSERT_EQ(z.currentQueueLength(), 3);

    z.updateStatus();
    CF_ASSERT_EQ(z.status, ZoneStatus::OVERLOADED);

    int out = -1;
    CF_ASSERT_TRUE(z.dequeueAgent(out));
    CF_ASSERT_EQ(out, 101);
    CF_ASSERT_EQ(z.currentQueueLength(), 2);

    z.closed = true;
    z.updateStatus();
    CF_ASSERT_EQ(z.status, ZoneStatus::CLOSED);
    CF_ASSERT_FALSE(z.enqueueAgent(105));
}

} // namespace

void registerAgentTests() {
    crowdflow::test::runTest("Agent: initialization and state strings",
                             testAgentInitializationAndStates);
    crowdflow::test::runTest("Agent: deterministic RNG reproducibility",
                             testDeterministicRngReproducibility);
    crowdflow::test::runTest("Agent: zone queue and status transitions",
                             testZoneQueueAndStatusTransitions);
}
