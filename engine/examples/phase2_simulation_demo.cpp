#include "algorithms/graph_algorithms.hpp"
#include "simulation/simulation_engine.hpp"

#include <iomanip>
#include <iostream>
#include <string>

namespace {

void printMetrics(const std::string& label, const crowdflow::sim::SimulationStateSnapshot& snap) {
    std::cout << "\n=== " << label << " (t=" << snap.simulation_time << "s, ticks="
              << snap.elapsed_ticks << ") ===\n";
    std::cout << "Spawned: " << snap.metrics.spawned_agents
              << " | Active: " << snap.metrics.active_agents
              << " | Completed: " << snap.metrics.completed_agents
              << " | Waiting: " << snap.metrics.total_waiting
              << " | Avg Wait: " << std::fixed << std::setprecision(2)
              << snap.metrics.average_wait_time << "s"
              << " | Congestion Events: " << snap.metrics.congestion_events << "\n";

    std::cout << "Zones (selected highlights):\n";
    for (std::size_t i = 0; i < snap.zones.size(); ++i) {
        const auto& z = snap.zones[i];
        if (z.occupancy > 0 || z.queue_length > 0 || z.status != "OPEN") {
            std::cout << "  [" << z.id << "] " << z.name << " (" << z.status << ")"
                      << " occ=" << z.occupancy << "/" << z.capacity
                      << " queue=" << z.queue_length
                      << " avg_wait=" << z.average_wait_time << "s\n";
        }
    }

    std::cout << "Active Pathways:\n";
    for (std::size_t i = 0; i < snap.pathways.size(); ++i) {
        const auto& p = snap.pathways[i];
        if (p.current_load > 0 || p.blocked) {
            std::cout << "  " << p.from << " -> " << p.to
                      << " load=" << p.current_load << "/" << p.capacity
                      << (p.blocked ? " [BLOCKED]" : "") << "\n";
        }
    }
}

} // namespace

int main() {
    using namespace crowdflow::sim;

    std::cout << "Crowdflow Phase 2 Simulation Demo — College Fest\n";

    // 1. Baseline & Queue Overload at Food Stall A / Registration.
    SimulationEngine overload_sim;
    SimulationConfig overload_cfg;
    overload_cfg.simulation_id = "demo-overload";
    overload_cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    overload_cfg.scenario = ScenarioType::QUEUE_OVERLOAD;
    overload_cfg.total_population = 120;
    overload_cfg.arrival_rate = 48.0;
    overload_cfg.duration_seconds = 240.0;
    overload_cfg.random_seed = 42;

    std::string err;
    if (!overload_sim.create(overload_cfg, err) || !overload_sim.start(err)) {
        std::cerr << "Failed to initialize overload demo: " << err << "\n";
        return 1;
    }
    overload_sim.step(75, err);
    printMetrics("College Fest Queue Overload (75 ticks)", overload_sim.getStateSnapshot());

    // 2. Blocked Pathway & Baseline Dijkstra Rerouting.
    SimulationEngine blocked_sim;
    SimulationConfig blocked_cfg;
    blocked_cfg.simulation_id = "demo-blocked";
    blocked_cfg.venue_template = VenueTemplateType::COLLEGE_FEST;
    blocked_cfg.scenario = ScenarioType::BLOCKED_PATHWAY;
    blocked_cfg.total_population = 100;
    blocked_cfg.arrival_rate = 36.0;
    blocked_cfg.duration_seconds = 240.0;
    blocked_cfg.blocked_pathway_from = 2; // Registration Desk
    blocked_cfg.blocked_pathway_to = 4;   // Food Stall B
    blocked_cfg.random_seed = 42;

    if (!blocked_sim.create(blocked_cfg, err) || !blocked_sim.start(err)) {
        std::cerr << "Failed to initialize blocked pathway demo: " << err << "\n";
        return 1;
    }
    const auto reroute = crowdflow::dsa::dijkstra(blocked_sim.graph(), 2, 4);
    std::cout << "\nDijkstra reroute from Registration Desk (2) to Food Stall B (4) with edge 2<->4 blocked:\n";
    if (reroute.found) {
        std::cout << "  Path:";
        for (std::size_t i = 0; i < reroute.path.size(); ++i) {
            std::cout << (i == 0 ? " " : " -> ") << reroute.path[i];
        }
        std::cout << " (total distance: " << reroute.total_cost << " m)\n";
    }

    blocked_sim.step(60, err);
    printMetrics("College Fest Blocked Pathway (60 ticks)", blocked_sim.getStateSnapshot());

    return 0;
}
