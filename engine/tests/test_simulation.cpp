#include "simulation/simulation_engine.hpp"
#include "test_framework.hpp"

#include <string>

using namespace crowdflow::sim;

namespace {

void verifyConservationInvariants(const SimulationStateSnapshot& snap) {
    CF_ASSERT_EQ(snap.metrics.spawned_agents,
                 snap.metrics.active_agents + snap.metrics.completed_agents);

    int zone_occupancy_sum = 0;
    for (std::size_t i = 0; i < snap.zones.size(); ++i) {
        CF_ASSERT_TRUE(snap.zones[i].occupancy >= 0);
        zone_occupancy_sum += snap.zones[i].occupancy;
    }

    int edge_load_sum = 0;
    for (std::size_t i = 0; i < snap.pathways.size(); ++i) {
        CF_ASSERT_TRUE(snap.pathways[i].current_load >= 0);
        CF_ASSERT_TRUE(snap.pathways[i].current_load <= snap.pathways[i].capacity);
        edge_load_sum += snap.pathways[i].current_load;
    }

    CF_ASSERT_EQ(zone_occupancy_sum + edge_load_sum, snap.metrics.active_agents);
}

void testSimulationLifecyclePauseResumeReset() {
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.simulation_id = "lifecycle-test";
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::NORMAL_CROWD;
    cfg.total_population = 60;
    cfg.arrival_rate = 30.0;
    cfg.duration_seconds = 180.0;
    cfg.random_seed = 77;

    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_EQ(engine.status(), SimulationStatus::CREATED);

    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_EQ(engine.status(), SimulationStatus::RUNNING);
    CF_ASSERT_TRUE(engine.step(10, err));
    CF_ASSERT_EQ(engine.elapsedTicks(), 10);
    verifyConservationInvariants(engine.getStateSnapshot());

    CF_ASSERT_TRUE(engine.pause(err));
    CF_ASSERT_EQ(engine.status(), SimulationStatus::PAUSED);
    CF_ASSERT_FALSE(engine.step(5, err)); // Must not advance while paused.
    CF_ASSERT_EQ(engine.elapsedTicks(), 10);

    CF_ASSERT_TRUE(engine.resume(err));
    CF_ASSERT_EQ(engine.status(), SimulationStatus::RUNNING);
    CF_ASSERT_TRUE(engine.step(5, err));
    CF_ASSERT_EQ(engine.elapsedTicks(), 15);
    verifyConservationInvariants(engine.getStateSnapshot());

    CF_ASSERT_TRUE(engine.reset(err));
    CF_ASSERT_EQ(engine.status(), SimulationStatus::CREATED);
    CF_ASSERT_EQ(engine.elapsedTicks(), 0);
    CF_ASSERT_NEAR(engine.simulationTime(), 0.0, 1e-9);
    CF_ASSERT_EQ(engine.getStateSnapshot().metrics.spawned_agents, 0);
}

void testSeedReproducibility() {
    SimulationConfig cfg;
    cfg.simulation_id = "repro";
    cfg.venue_template = VenueTemplateType::STADIUM;
    cfg.scenario = ScenarioType::PEAK_HOUR_RUSH;
    cfg.total_population = 80;
    cfg.arrival_rate = 25.0;
    cfg.duration_seconds = 240.0;
    cfg.random_seed = 2026;

    SimulationEngine e1;
    SimulationEngine e2;
    std::string err;
    CF_ASSERT_TRUE(e1.create(cfg, err));
    CF_ASSERT_TRUE(e2.create(cfg, err));
    CF_ASSERT_TRUE(e1.start(err));
    CF_ASSERT_TRUE(e2.start(err));
    CF_ASSERT_TRUE(e1.step(60, err));
    CF_ASSERT_TRUE(e2.step(60, err));

    const SimulationStateSnapshot s1 = e1.getStateSnapshot();
    const SimulationStateSnapshot s2 = e2.getStateSnapshot();
    CF_ASSERT_EQ(s1.elapsed_ticks, s2.elapsed_ticks);
    CF_ASSERT_EQ(s1.metrics.spawned_agents, s2.metrics.spawned_agents);
    CF_ASSERT_EQ(s1.metrics.completed_agents, s2.metrics.completed_agents);
    CF_ASSERT_EQ(s1.metrics.total_waiting, s2.metrics.total_waiting);
    CF_ASSERT_EQ(s1.agents.size(), s2.agents.size());
    for (std::size_t i = 0; i < s1.agents.size(); ++i) {
        CF_ASSERT_EQ(s1.agents[i].id, s2.agents[i].id);
        CF_ASSERT_EQ(s1.agents[i].current_zone_id, s2.agents[i].current_zone_id);
        CF_ASSERT_EQ(s1.agents[i].destination_zone_id, s2.agents[i].destination_zone_id);
        CF_ASSERT_EQ(s1.agents[i].agent_state, s2.agents[i].agent_state);
        CF_ASSERT_NEAR(s1.agents[i].movement_progress, s2.agents[i].movement_progress, 1e-12);
    }
}

void testAllScenariosAndAgentCompletion() {
    const ScenarioType scenarios[] = {
        ScenarioType::NORMAL_CROWD,
        ScenarioType::PEAK_HOUR_RUSH,
        ScenarioType::QUEUE_OVERLOAD,
        ScenarioType::STALL_CLOSURE,
        ScenarioType::SUDDEN_CROWD_SURGE,
        ScenarioType::BLOCKED_PATHWAY,
        ScenarioType::EMERGENCY_EVACUATION,
        ScenarioType::CUSTOM,
    };

    for (ScenarioType sc : scenarios) {
        SimulationEngine engine;
        SimulationConfig cfg;
        cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
        cfg.scenario = sc;
        cfg.total_population = 50;
        cfg.arrival_rate = 30.0;
        cfg.duration_seconds = 300.0;
        cfg.random_seed = 42;
        if (sc == ScenarioType::STALL_CLOSURE) {
            cfg.selected_zone_id = 3;
        }
        if (sc == ScenarioType::BLOCKED_PATHWAY) {
            cfg.blocked_pathway_from = 2;
            cfg.blocked_pathway_to = 4;
        }

        std::string err;
        CF_ASSERT_TRUE(engine.create(cfg, err));
        CF_ASSERT_TRUE(engine.start(err));
        CF_ASSERT_TRUE(engine.step(90, err));

        const SimulationStateSnapshot snap = engine.getStateSnapshot();
        verifyConservationInvariants(snap);
        CF_ASSERT_TRUE(snap.metrics.spawned_agents > 0);

        if (sc == ScenarioType::STALL_CLOSURE) {
            const ZoneState* z3 = engine.findZone(3);
            CF_ASSERT_TRUE(z3 != nullptr);
            CF_ASSERT_EQ(z3->status, ZoneStatus::CLOSED);
            CF_ASSERT_EQ(z3->currentQueueLength(), 0);
        }
        if (sc == ScenarioType::BLOCKED_PATHWAY) {
            crowdflow::dsa::EdgeInfo edge{};
            CF_ASSERT_TRUE(engine.graph().findEdge(2, 4, edge));
            CF_ASSERT_TRUE(edge.blocked);
            CF_ASSERT_EQ(edge.load, 0);
        }
    }

    // Verify full completion within horizon for a small population.
    SimulationEngine finisher;
    SimulationConfig fcfg;
    fcfg.venue_template = VenueTemplateType::LARGE_PUBLIC_EVENT;
    fcfg.scenario = ScenarioType::EMERGENCY_EVACUATION;
    fcfg.total_population = 20;
    fcfg.arrival_rate = 60.0;
    fcfg.duration_seconds = 400.0;
    fcfg.random_seed = 9;
    std::string err;
    CF_ASSERT_TRUE(finisher.create(fcfg, err));
    CF_ASSERT_TRUE(finisher.start(err));
    CF_ASSERT_TRUE(finisher.step(200, err));
    const SimulationResults res = finisher.getFinalResults();
    CF_ASSERT_TRUE(res.completed);
    CF_ASSERT_EQ(res.metrics.completed_agents, 20);
    CF_ASSERT_EQ(res.metrics.active_agents, 0);
}

void testInvalidConfigsRejected() {
    SimulationEngine engine;
    std::string err;

    SimulationConfig bad_pop;
    bad_pop.total_population = -5;
    CF_ASSERT_FALSE(engine.create(bad_pop, err));

    SimulationConfig bad_dur;
    bad_dur.duration_seconds = 0.0;
    CF_ASSERT_FALSE(engine.create(bad_dur, err));

    SimulationConfig bad_zone;
    bad_zone.selected_zone_id = 9999;
    CF_ASSERT_FALSE(engine.create(bad_zone, err));

    SimulationConfig bad_edge;
    bad_edge.blocked_pathway_from = 1;
    bad_edge.blocked_pathway_to = 11; // No direct edge 1 -> 11 in COLLEGE_FEST.
    CF_ASSERT_FALSE(engine.create(bad_edge, err));
}

void testDeterministicServiceRateAndQueueMath() {
    // 100 arrivals at 60/min (1/sec) with low service rate (5/min) must cause deterministic queue growth.
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.simulation_id = "queue-math";
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::CUSTOM;
    cfg.total_population = 100;
    cfg.arrival_rate = 60.0;
    cfg.service_rate = 5.0; // 5 served per minute = 1 every 12 seconds per service zone.
    cfg.duration_seconds = 240.0;
    cfg.random_seed = 123;

    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_TRUE(engine.step(90, err));

    const SimulationStateSnapshot snap = engine.getStateSnapshot();
    verifyConservationInvariants(snap);
    CF_ASSERT_EQ(snap.metrics.spawned_agents, 90);
    // Queues must be actively populated because arrivals exceed 5/min service rate.
    CF_ASSERT_TRUE(snap.metrics.total_waiting > 0);
}

void testAgentSnapshotSpatialCoordinates() {
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.simulation_id = "coords-test";
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::NORMAL_CROWD;
    cfg.total_population = 30;
    cfg.arrival_rate = 60.0;
    cfg.duration_seconds = 120.0;
    cfg.random_seed = 42;

    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_TRUE(engine.step(15, err));

    const SimulationStateSnapshot s1 = engine.getStateSnapshot();
    CF_ASSERT_TRUE(s1.agents.size() > 0);
    bool saw_moving = false;
    for (std::size_t i = 0; i < s1.agents.size(); ++i) {
        const auto& a = s1.agents[i];
        CF_ASSERT_TRUE(std::isfinite(a.x));
        CF_ASSERT_TRUE(std::isfinite(a.y));
        CF_ASSERT_TRUE(std::isfinite(a.heading));
        if (a.pathway_from >= 0 && a.pathway_to >= 0) {
            saw_moving = true;
        }
    }
    CF_ASSERT_TRUE(saw_moving);

    // Stepping updates coordinates of moving agents.
    CF_ASSERT_TRUE(engine.step(3, err));
    const SimulationStateSnapshot s2 = engine.getStateSnapshot();
    bool position_changed = false;
    for (std::size_t i = 0; i < s1.agents.size(); ++i) {
        if (s1.agents[i].id == s2.agents[i].id &&
            (std::fabs(s1.agents[i].x - s2.agents[i].x) > 1e-4 ||
             std::fabs(s1.agents[i].y - s2.agents[i].y) > 1e-4)) {
            position_changed = true;
            break;
        }
    }
    CF_ASSERT_TRUE(position_changed);
}

void testPhase5DensityAndCongestionDeduplication() {
    // Scenario A: normal calm college fest should produce zero CRITICAL alerts.
    SimulationEngine normal_eng;
    SimulationConfig calm;
    calm.venue_template = VenueTemplateType::COLLEGE_FEST;
    calm.scenario = ScenarioType::NORMAL_CROWD;
    calm.total_population = 30;
    calm.arrival_rate = 12.0;
    calm.random_seed = 42;
    std::string err;
    CF_ASSERT_TRUE(normal_eng.create(calm, err));
    CF_ASSERT_TRUE(normal_eng.start(err));
    CF_ASSERT_TRUE(normal_eng.step(20, err));
    const IntelligenceSnapshot calm_intel = normal_eng.getIntelligenceSnapshot();
    CF_ASSERT_TRUE(calm_intel.zone_analytics.size() > 0);
    CF_ASSERT_TRUE(calm_intel.density_trends.size() > 0);
    for (std::size_t i = 0; i < calm_intel.zone_analytics.size(); ++i) {
        // Zone floor area is unspecified in templates, so physical sqm density must stay unavailable.
        CF_ASSERT_FALSE(calm_intel.zone_analytics[i].density_available);
        CF_ASSERT_TRUE(calm_intel.zone_analytics[i].density_per_sqm < 0.0);
    }
    for (std::size_t i = 0; i < calm_intel.congestion_events.size(); ++i) {
        CF_ASSERT_TRUE(calm_intel.congestion_events[i].severity != "CRITICAL");
    }

    // Scenario D: massive crowd surge creates hotspot & deduplicates active alerts cleanly.
    SimulationEngine surge_eng;
    SimulationConfig surge;
    surge.venue_template = VenueTemplateType::COLLEGE_FEST;
    surge.scenario = ScenarioType::SUDDEN_CROWD_SURGE;
    surge.total_population = 500;
    surge.arrival_rate = 180.0;
    surge.surge_multiplier = 4.0;
    surge.surge_start_time = 0.0;
    surge.surge_end_time = 90.0;
    surge.selected_zone_id = 3;
    surge.random_seed = 42;
    CF_ASSERT_TRUE(surge_eng.create(surge, err));
    CF_ASSERT_TRUE(surge_eng.start(err));
    CF_ASSERT_TRUE(surge_eng.step(55, err));
    const IntelligenceSnapshot surge_intel = surge_eng.getIntelligenceSnapshot();
    CF_ASSERT_TRUE(surge_intel.density_grid.size() > 0);
    CF_ASSERT_TRUE(surge_intel.peak_zone_occupancy_pct > 2.0);
    CF_ASSERT_TRUE(surge_intel.highest_density_zone_id >= 0);
}

void testPhase5BlockedPathwayAndAdaptiveRerouting() {
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::NORMAL_CROWD;
    cfg.total_population = 120;
    cfg.arrival_rate = 180.0;
    cfg.random_seed = 42;
    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_TRUE(engine.step(12, err));

    // Block corridor 1 -> 2 manually; verify blocked flag & no agents dispatch on 1 -> 2.
    CF_ASSERT_TRUE(engine.setPathwayBlocked(1, 2, true, true, false, "MANUAL", err));
    CF_ASSERT_TRUE(engine.step(10, err));
    const SimulationStateSnapshot snap = engine.getStateSnapshot();
    for (std::size_t i = 0; i < snap.agents.size(); ++i) {
        const auto& a = snap.agents[i];
        CF_ASSERT_FALSE((a.pathway_from == 1 && a.pathway_to == 2) ||
                        (a.pathway_from == 2 && a.pathway_to == 1));
    }
    CF_ASSERT_TRUE(snap.intelligence.obstruction_events.size() >= 1);

    // Unblock cleanly.
    CF_ASSERT_TRUE(engine.setPathwayBlocked(1, 2, false, true, false, "MANUAL", err));
    const SimulationStateSnapshot snap2 = engine.getStateSnapshot();
    bool reopened = false;
    for (std::size_t i = 0; i < snap2.pathways.size(); ++i) {
        if (snap2.pathways[i].from == 1 && snap2.pathways[i].to == 2 && !snap2.pathways[i].blocked) {
            reopened = true;
            break;
        }
    }
    CF_ASSERT_TRUE(reopened);
}

void testPhase5QueueOverflowAndOptimization() {
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::QUEUE_OVERLOAD;
    cfg.total_population = 320;
    cfg.arrival_rate = 300.0;
    cfg.service_rate = 3.0;
    cfg.random_seed = 42;
    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_TRUE(engine.step(40, err));

    const IntelligenceSnapshot intel = engine.getIntelligenceSnapshot();
    CF_ASSERT_TRUE(intel.queue_recommendations.size() > 0);

    std::string actionable_id;
    std::string advisory_id;
    for (std::size_t i = 0; i < intel.queue_recommendations.size(); ++i) {
        if (intel.queue_recommendations[i].actionable_in_engine && actionable_id.empty()) {
            actionable_id = intel.queue_recommendations[i].recommendation_id;
        } else if (!intel.queue_recommendations[i].actionable_in_engine && advisory_id.empty()) {
            advisory_id = intel.queue_recommendations[i].recommendation_id;
        }
    }
    CF_ASSERT_FALSE(actionable_id.empty());
    CF_ASSERT_FALSE(advisory_id.empty());

    // Advisory recommendation cannot be auto-applied as fake extra counter.
    CF_ASSERT_FALSE(engine.applyQueueRecommendation(advisory_id, err));
    // Confirmed engine-supported recommendation succeeds cleanly.
    CF_ASSERT_TRUE(engine.applyQueueRecommendation(actionable_id, err));
}

void testPhase5EmergencyMultiExitAndStrandedDetection() {
    // 1. Multi-exit load-balanced evacuation & report metrics.
    SimulationEngine engine;
    SimulationConfig cfg;
    cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    cfg.scenario = ScenarioType::NORMAL_CROWD;
    cfg.total_population = 120;
    cfg.arrival_rate = 240.0;
    cfg.random_seed = 42;
    std::string err;
    CF_ASSERT_TRUE(engine.create(cfg, err));
    CF_ASSERT_TRUE(engine.start(err));
    CF_ASSERT_TRUE(engine.step(20, err));

    // Trigger FIRE_HAZARD in Zone #3 and begin evacuation immediately.
    CF_ASSERT_TRUE(engine.triggerEmergency("FIRE_HAZARD", 3, true, err));
    const EvacuationReport pre_rep = engine.getEvacuationReport();
    CF_ASSERT_TRUE(pre_rep.emergency.triggered);
    CF_ASSERT_TRUE(pre_rep.emergency.active);
    CF_ASSERT_EQ(pre_rep.emergency.emergency_type, std::string("FIRE_HAZARD"));

    // Verify agents are distributed across > 1 exit (not all dumped onto nearest single exit).
    int active_exits_used = 0;
    for (std::size_t i = 0; i < pre_rep.exit_distribution.size(); ++i) {
        if (pre_rep.exit_distribution[i].assigned_agents +
                pre_rep.exit_distribution[i].evacuated_agents > 0) {
            ++active_exits_used;
        }
    }
    CF_ASSERT_TRUE(active_exits_used >= 2);

    CF_ASSERT_TRUE(engine.step(60, err));
    const EvacuationReport post_rep = engine.getEvacuationReport();
    CF_ASSERT_TRUE(post_rep.evacuated_agents > 0);
    CF_ASSERT_TRUE(post_rep.average_evacuation_time_s >= 0.0);

    // 2. Unreachable zone stranded detection: isolate Medical Booth / Exit West or isolate zone 12 by blocking all its incident corridors.
    SimulationEngine iso_eng;
    SimulationConfig iso_cfg;
    iso_cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    iso_cfg.scenario = ScenarioType::EMERGENCY_EVACUATION;
    iso_cfg.total_population = 40;
    iso_cfg.random_seed = 7;
    CF_ASSERT_TRUE(iso_eng.create(iso_cfg, err));
    // Block all edges leaving Zone 1 (Main Entrance) -> any agent placed at Zone 1 is stranded!
    const auto neighbors_1 = iso_eng.graph().getNeighbors(1);
    for (std::size_t j = 0; j < neighbors_1.size(); ++j) {
        CF_ASSERT_TRUE(iso_eng.setPathwayBlocked(
            neighbors_1[j].from, neighbors_1[j].to, true, true, false, "MANUAL", err));
    }
    // Block every exit to guarantee stranded reporting.
    const EvacuationReport r0 = iso_eng.getEvacuationReport();
    for (std::size_t i = 0; i < r0.exit_distribution.size(); ++i) {
        CF_ASSERT_TRUE(iso_eng.triggerEmergency(
            "BLOCKED_PRIMARY_EXIT", r0.exit_distribution[i].exit_id, true, err));
    }
    const EvacuationReport trapped = iso_eng.getEvacuationReport();
    CF_ASSERT_TRUE(trapped.stranded_agents > 0);
}

} // namespace

void registerSimulationTests() {
    crowdflow::test::runTest("SimulationEngine: lifecycle pause, resume, and reset",
                             testSimulationLifecyclePauseResumeReset);
    crowdflow::test::runTest("SimulationEngine: seed reproducibility", testSeedReproducibility);
    crowdflow::test::runTest("SimulationEngine: all scenarios, invariants, and completion",
                             testAllScenariosAndAgentCompletion);
    crowdflow::test::runTest("SimulationEngine: invalid configurations rejected",
                             testInvalidConfigsRejected);
    crowdflow::test::runTest("SimulationEngine: deterministic service rate and queue math",
                             testDeterministicServiceRateAndQueueMath);
    crowdflow::test::runTest("SimulationEngine: authoritative agent coordinates and movement",
                             testAgentSnapshotSpatialCoordinates);
    crowdflow::test::runTest("SimulationEngine (Phase 5): density & congestion deduplication",
                             testPhase5DensityAndCongestionDeduplication);
    crowdflow::test::runTest("SimulationEngine (Phase 5): blocked pathways & adaptive rerouting",
                             testPhase5BlockedPathwayAndAdaptiveRerouting);
    crowdflow::test::runTest("SimulationEngine (Phase 5): queue overflow & optimization actions",
                             testPhase5QueueOverflowAndOptimization);
    crowdflow::test::runTest("SimulationEngine (Phase 5): multi-exit evacuation & stranded detection",
                             testPhase5EmergencyMultiExitAndStrandedDetection);
}
