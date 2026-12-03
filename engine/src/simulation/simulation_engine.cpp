#include "simulation/simulation_engine.hpp"

#include "algorithms/graph_algorithms.hpp"

#include <algorithm>
#include <cmath>
#include <limits>

namespace crowdflow::sim {

bool SimulationEngine::create(const SimulationConfig& config, std::string& error_message) {
    return initializeFromConfig(config, error_message);
}

bool SimulationEngine::initializeFromConfig(const SimulationConfig& config,
                                            std::string& error_message) {
    if (config.total_population < 0 || config.total_population > 50000) {
        error_message = "total_population must be in [0, 50000]";
        return false;
    }
    if (!std::isfinite(config.arrival_rate) || config.arrival_rate < 0.0) {
        error_message = "arrival_rate must be finite and non-negative";
        return false;
    }
    if (!std::isfinite(config.service_rate) || config.service_rate < 0.0) {
        error_message = "service_rate must be finite and non-negative";
        return false;
    }
    if (!std::isfinite(config.duration_seconds) || config.duration_seconds <= 0.0) {
        error_message = "duration_seconds must be positive";
        return false;
    }
    if (!std::isfinite(config.tick_interval_seconds) || config.tick_interval_seconds <= 0.0) {
        error_message = "tick_interval_seconds must be positive";
        return false;
    }
    if (!std::isfinite(config.simulation_speed) || config.simulation_speed <= 0.0) {
        error_message = "simulation_speed must be positive";
        return false;
    }
    if (!std::isfinite(config.surge_multiplier) || config.surge_multiplier <= 0.0) {
        error_message = "surge_multiplier must be positive";
        return false;
    }

    VenueTopology topo = buildVenueTemplate(config.venue_template);
    const VenueTemplateValidationResult validation = validateVenueTopology(topo);
    if (!validation.valid) {
        error_message = validation.errors.empty()
                            ? "Invalid venue template topology"
                            : validation.errors[0];
        return false;
    }

    if (config.selected_zone_id >= 0 && !topo.zone_index.contains(config.selected_zone_id)) {
        error_message = "selected_zone_id does not exist in selected venue template";
        return false;
    }

    if ((config.blocked_pathway_from >= 0 || config.blocked_pathway_to >= 0)) {
        if (config.blocked_pathway_from < 0 || config.blocked_pathway_to < 0) {
            error_message = "Both blocked_pathway_from and blocked_pathway_to must be specified";
            return false;
        }
        if (!topo.graph.hasEdge(config.blocked_pathway_from, config.blocked_pathway_to)) {
            error_message = "Specified blocked pathway does not exist in selected venue template";
            return false;
        }
    }

    // Apply validated configuration and initialize simulation state.
    config_ = config;
    if (config_.simulation_id.empty()) {
        config_.simulation_id = "sim-1";
    }

    graph_ = std::move(topo.graph);
    zones_ = std::move(topo.zones);
    zone_index_ = std::move(topo.zone_index);

    agents_.clear();
    agent_index_.clear();
    entrance_ids_.clear();
    exit_ids_.clear();
    activity_ids_.clear();

    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        // Apply user-specified service rate override if > 0.
        if (config_.service_rate > 0.0 && z.isServiceZone()) {
            z.service_rate = config_.service_rate;
        }
        if (z.zone_type == SimZoneType::ENTRANCE) {
            entrance_ids_.pushBack(z.id);
        } else if (z.isExitZone()) {
            exit_ids_.pushBack(z.id);
        } else if (z.zone_type != SimZoneType::CORRIDOR) {
            activity_ids_.pushBack(z.id);
        }
    }

    status_ = SimulationStatus::CREATED;
    simulation_time_ = 0.0;
    elapsed_ticks_ = 0;
    rng_.reseed(config_.random_seed);
    arrival_accumulator_ = 0.0;
    next_agent_id_ = 1;
    completed_agents_count_ = 0;
    congestion_events_ = 0;
    total_completed_wait_time_ = 0.0;
    wait_sample_count_ = 0;
    max_zone_occupancy_ratio_seen_ = 0.0;

    applyScenarioSetup();
    initialized_ = true;
    return true;
}

void SimulationEngine::applyScenarioSetup() {
    switch (config_.scenario) {
        case ScenarioType::NORMAL_CROWD:
            break;

        case ScenarioType::PEAK_HOUR_RUSH: {
            // Boost arrival rate across entrances if caller left default rate low.
            config_.arrival_rate = std::max(config_.arrival_rate * 2.0, 36.0);
            break;
        }

        case ScenarioType::QUEUE_OVERLOAD: {
            // Ensure arrival rate strictly exceeds service rate at service counters/stalls.
            if (config_.service_rate <= 0.0) {
                for (std::size_t i = 0; i < zones_.size(); ++i) {
                    if (zones_[i].zone_type == SimZoneType::FOOD_STALL ||
                        zones_[i].zone_type == SimZoneType::TICKET_COUNTER ||
                        zones_[i].zone_type == SimZoneType::SECURITY_CHECK) {
                        zones_[i].service_rate = std::max(2.0, zones_[i].service_rate * 0.45);
                    }
                }
            }
            config_.arrival_rate = std::max(config_.arrival_rate, 32.0);
            break;
        }

        case ScenarioType::STALL_CLOSURE: {
            int target_id = config_.selected_zone_id;
            if (target_id < 0) {
                for (std::size_t i = 0; i < zones_.size(); ++i) {
                    if (zones_[i].zone_type == SimZoneType::FOOD_STALL) {
                        target_id = zones_[i].id;
                        break;
                    }
                }
            }
            if (target_id >= 0) {
                config_.selected_zone_id = target_id;
                ZoneState* z = getMutableZone(target_id);
                if (z != nullptr) {
                    z->closed = true;
                    z->updateStatus();
                }
            }
            break;
        }

        case ScenarioType::SUDDEN_CROWD_SURGE: {
            if (config_.selected_zone_id < 0 && !entrance_ids_.empty()) {
                config_.selected_zone_id = entrance_ids_[0];
            }
            break;
        }

        case ScenarioType::BLOCKED_PATHWAY: {
            int from_id = config_.blocked_pathway_from;
            int to_id = config_.blocked_pathway_to;
            if (from_id < 0 || to_id < 0) {
                const VenueTopology ref = buildVenueTemplate(config_.venue_template);
                from_id = ref.summary.default_blocked_from;
                to_id = ref.summary.default_blocked_to;
            }
            if (from_id >= 0 && to_id >= 0 && graph_.hasEdge(from_id, to_id)) {
                config_.blocked_pathway_from = from_id;
                config_.blocked_pathway_to = to_id;
                graph_.setEdgeBlocked(from_id, to_id, true, true);
            }
            break;
        }

        case ScenarioType::EMERGENCY_EVACUATION: {
            // Seed initial crowd inside the venue so evacuation routing is immediately active.
            const int initial_inside = std::min(config_.total_population, std::max(10, config_.total_population / 2));
            for (int i = 0; i < initial_inside; ++i) {
                int start_zone = entrance_ids_[0];
                if (!activity_ids_.empty()) {
                    const int idx = rng_.nextInt(0, static_cast<int>(activity_ids_.size()) - 1);
                    start_zone = activity_ids_[static_cast<std::size_t>(idx)];
                }
                Agent a;
                a.id = next_agent_id_++;
                a.current_zone_id = start_zone;
                a.desired_speed = 2.2;
                a.priority = 10;
                a.state = AgentState::EVACUATING;

                double cost = 0.0;
                const int exit_id = selectNearestReachableExit(start_zone, cost);
                a.destination_zone_id = exit_id;
                a.final_goal_zone_id = exit_id;
                if (exit_id >= 0) {
                    planRouteForAgent(a, exit_id);
                }

                ZoneState* z = getMutableZone(start_zone);
                if (z != nullptr) {
                    ++z->current_occupancy;
                }
                const std::size_t agent_idx = agents_.size();
                agents_.pushBack(std::move(a));
                agent_index_.insert(agents_[agent_idx].id, agent_idx);
            }
            break;
        }

        case ScenarioType::CUSTOM: {
            if (config_.blocked_pathway_from >= 0 && config_.blocked_pathway_to >= 0) {
                graph_.setEdgeBlocked(config_.blocked_pathway_from, config_.blocked_pathway_to, true, true);
            }
            break;
        }
    }
    updateZoneStatusesAndEvents();
}

bool SimulationEngine::start(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (status_ == SimulationStatus::COMPLETED) {
        error_message = "Simulation is already completed; call reset to run again";
        return false;
    }
    status_ = SimulationStatus::RUNNING;
    return true;
}

bool SimulationEngine::pause(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (status_ != SimulationStatus::RUNNING) {
        error_message = "Only a RUNNING simulation can be paused";
        return false;
    }
    status_ = SimulationStatus::PAUSED;
    return true;
}

bool SimulationEngine::resume(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (status_ != SimulationStatus::PAUSED) {
        error_message = "Only a PAUSED simulation can be resumed";
        return false;
    }
    status_ = SimulationStatus::RUNNING;
    return true;
}

bool SimulationEngine::step(int ticks, std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (ticks <= 0 || ticks > 10000) {
        error_message = "ticks must be between 1 and 10000";
        return false;
    }
    if (status_ == SimulationStatus::PAUSED) {
        error_message = "Simulation is paused; resume before stepping";
        return false;
    }
    if (status_ == SimulationStatus::COMPLETED) {
        error_message = "Simulation is already completed; reset to run again";
        return false;
    }
    if (status_ == SimulationStatus::CREATED) {
        status_ = SimulationStatus::RUNNING;
    }

    for (int i = 0; i < ticks; ++i) {
        if (status_ != SimulationStatus::RUNNING) {
            break;
        }
        advanceOneTick();
    }
    return true;
}

bool SimulationEngine::reset(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    const SimulationConfig saved = config_;
    return initializeFromConfig(saved, error_message);
}

void SimulationEngine::destroy() noexcept {
    initialized_ = false;
    status_ = SimulationStatus::CREATED;
    simulation_time_ = 0.0;
    elapsed_ticks_ = 0;
    arrival_accumulator_ = 0.0;
    next_agent_id_ = 1;
    completed_agents_count_ = 0;
    congestion_events_ = 0;
    total_completed_wait_time_ = 0.0;
    wait_sample_count_ = 0;
    max_zone_occupancy_ratio_seen_ = 0.0;
    graph_.clear();
    zones_.clear();
    zone_index_.clear();
    agents_.clear();
    agent_index_.clear();
    entrance_ids_.clear();
    exit_ids_.clear();
    activity_ids_.clear();
}

void SimulationEngine::advanceOneTick() {
    const double dt = config_.tick_interval_seconds;

    processArrivals(dt);
    updateMovingAgents(dt);
    dispatchZoneAgents();
    processServiceZones(dt);

    if (config_.scenario == ScenarioType::STALL_CLOSURE && config_.selected_zone_id >= 0) {
        redirectAgentsFromClosedZone(config_.selected_zone_id);
    } else if (config_.scenario == ScenarioType::EMERGENCY_EVACUATION) {
        triggerEmergencyEvacuation();
    }

    updateZoneStatusesAndEvents();
    simulation_time_ += dt;
    ++elapsed_ticks_;
    checkCompletion();
}

void SimulationEngine::processArrivals(double dt_seconds) {
    const int spawned_so_far = static_cast<int>(agents_.size());
    if (spawned_so_far >= config_.total_population) {
        return;
    }

    double effective_rate = config_.arrival_rate;
    if (config_.scenario == ScenarioType::SUDDEN_CROWD_SURGE &&
        simulation_time_ >= config_.surge_start_time &&
        simulation_time_ <= config_.surge_end_time) {
        effective_rate *= config_.surge_multiplier;
    }

    arrival_accumulator_ += effective_rate * (dt_seconds / 60.0);

    while (arrival_accumulator_ >= 1.0 &&
           static_cast<int>(agents_.size()) < config_.total_population) {
        int entrance_id = selectEntranceZoneId();
        if (config_.scenario == ScenarioType::SUDDEN_CROWD_SURGE &&
            config_.selected_zone_id >= 0 &&
            simulation_time_ >= config_.surge_start_time &&
            simulation_time_ <= config_.surge_end_time) {
            const ZoneState* surge_zone = getZone(config_.selected_zone_id);
            if (surge_zone != nullptr && !surge_zone->closed) {
                entrance_id = surge_zone->id;
            }
        }

        ZoneState* entrance_zone = getMutableZone(entrance_id);
        if (entrance_zone == nullptr) {
            break;
        }

        Agent a;
        a.id = next_agent_id_++;
        a.current_zone_id = entrance_id;
        a.desired_speed = 1.25 + 0.35 * rng_.nextDouble();

        if (config_.scenario == ScenarioType::EMERGENCY_EVACUATION) {
            a.state = AgentState::EVACUATING;
            a.priority = 10;
            a.desired_speed = 2.2;
            double cost = 0.0;
            const int exit_id = selectNearestReachableExit(entrance_id, cost);
            a.destination_zone_id = exit_id;
            a.final_goal_zone_id = exit_id;
        } else {
            a.state = AgentState::ARRIVING;
            a.destination_zone_id = selectInitialDestinationZoneId(entrance_id);
            double exit_cost = 0.0;
            a.final_goal_zone_id = selectNearestReachableExit(a.destination_zone_id, exit_cost);
        }

        if (a.destination_zone_id >= 0) {
            planRouteForAgent(a, a.destination_zone_id);
        }

        ++entrance_zone->current_occupancy;

        const std::size_t idx = agents_.size();
        agents_.pushBack(std::move(a));
        agent_index_.insert(agents_[idx].id, idx);

        arrival_accumulator_ -= 1.0;
    }
}

void SimulationEngine::updateMovingAgents(double dt_seconds) {
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& agent = agents_[i];
        if (agent.pathway_from < 0 || agent.pathway_to < 0) {
            continue;
        }

        dsa::EdgeInfo edge{};
        if (!graph_.findEdge(agent.pathway_from, agent.pathway_to, edge)) {
            agent.pathway_from = -1;
            agent.pathway_to = -1;
            agent.movement_progress = 0.0;
            continue;
        }

        // Handle blocked pathway mid-traversal: return safely if barely started, else finish clearing.
        if (edge.blocked && agent.movement_progress < 0.35) {
            graph_.setEdgeLoad(edge.from, edge.to, std::max(0, edge.load - 1), false);
            ZoneState* origin = getMutableZone(edge.from);
            if (origin != nullptr) {
                ++origin->current_occupancy;
            }
            agent.current_zone_id = edge.from;
            agent.pathway_from = -1;
            agent.pathway_to = -1;
            agent.movement_progress = 0.0;
            agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
            if (agent.destination_zone_id >= 0) {
                planRouteForAgent(agent, agent.destination_zone_id);
            }
            continue;
        }

        const double step_progress = (agent.desired_speed * dt_seconds) / std::max(1.0, edge.distance);
        agent.movement_progress = std::min(1.0, agent.movement_progress + step_progress);

        if (agent.movement_progress < 1.0) {
            continue;
        }

        ZoneState* target_zone = getMutableZone(edge.to);
        if (target_zone == nullptr) {
            continue;
        }

        // Respect target zone capacity unless it is an exit or agent is evacuating.
        const bool can_enter = target_zone->isExitZone() ||
                               agent.state == AgentState::EVACUATING ||
                               target_zone->current_occupancy < target_zone->max_capacity;
        if (!can_enter) {
            ++congestion_events_;
            agent.accumulated_wait_time += dt_seconds;
            continue;
        }

        // Transition agent from pathway onto target zone.
        graph_.setEdgeLoad(edge.from, edge.to, std::max(0, edge.load - 1), false);
        agent.current_zone_id = edge.to;
        agent.pathway_from = -1;
        agent.pathway_to = -1;
        agent.movement_progress = 0.0;
        ++target_zone->current_occupancy;
        if (agent.route_cursor + 1 < agent.planned_route.size() &&
            agent.planned_route[agent.route_cursor + 1] == edge.to) {
            ++agent.route_cursor;
        }

        if (target_zone->closed && !target_zone->isExitZone()) {
            const int fallback = selectFallbackServiceZoneId(target_zone->id);
            agent.destination_zone_id = fallback;
            planRouteForAgent(agent, fallback);
            agent.state = AgentState::WAITING;
        }
    }
}

void SimulationEngine::dispatchZoneAgents() {
    const double dt = config_.tick_interval_seconds;

    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& agent = agents_[i];
        if (agent.state == AgentState::COMPLETED ||
            agent.state == AgentState::QUEUED ||
            agent.state == AgentState::SERVICING ||
            agent.pathway_from >= 0) {
            continue;
        }

        ZoneState* zone = getMutableZone(agent.current_zone_id);
        if (zone == nullptr) {
            continue;
        }

        // Check if agent has arrived at its current target zone.
        if (agent.current_zone_id == agent.destination_zone_id) {
            if (zone->isExitZone()) {
                zone->current_occupancy = std::max(0, zone->current_occupancy - 1);
                agent.state = AgentState::COMPLETED;
                ++completed_agents_count_;
                continue;
            }

            if (zone->closed) {
                const int fallback = selectFallbackServiceZoneId(zone->id);
                agent.destination_zone_id = fallback;
                planRouteForAgent(agent, fallback);
                agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
            } else if (zone->isServiceZone() && !agent.has_visited_activity &&
                       agent.state != AgentState::EVACUATING) {
                if (zone->enqueueAgent(agent.id)) {
                    agent.state = AgentState::QUEUED;
                    agent.wait_start_time = simulation_time_;
                    continue;
                }
                // Queue is full: spillover into WAITING state.
                agent.state = AgentState::WAITING;
                agent.accumulated_wait_time += dt;
                ++congestion_events_;
                continue;
            } else {
                // Non-service gathering/stage zone: brief deterministic dwell before heading to exit.
                if (!agent.has_visited_activity && agent.state != AgentState::EVACUATING) {
                    if (agent.dwell_remaining_seconds <= 0.0) {
                        agent.dwell_remaining_seconds = 5.0 + 10.0 * rng_.nextDouble();
                        agent.state = AgentState::SERVICING;
                        continue;
                    }
                }
                double exit_cost = 0.0;
                const int exit_id = selectNearestReachableExit(agent.current_zone_id, exit_cost);
                agent.has_visited_activity = true;
                agent.destination_zone_id = exit_id;
                agent.final_goal_zone_id = exit_id;
                agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::EXITING;
                if (exit_id >= 0) {
                    planRouteForAgent(agent, exit_id);
                }
            }
        }

        if (agent.state == AgentState::SERVICING) {
            agent.dwell_remaining_seconds -= dt;
            if (agent.dwell_remaining_seconds > 0.0) {
                continue;
            }
            double exit_cost = 0.0;
            const int exit_id = selectNearestReachableExit(agent.current_zone_id, exit_cost);
            agent.has_visited_activity = true;
            agent.destination_zone_id = exit_id;
            agent.final_goal_zone_id = exit_id;
            agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::EXITING;
            if (exit_id >= 0) {
                planRouteForAgent(agent, exit_id);
            }
        }

        // Advance agent onto next pathway hop if a valid route exists.
        if (agent.destination_zone_id < 0 || agent.current_zone_id == agent.destination_zone_id) {
            continue;
        }

        bool need_replan = agent.planned_route.empty() ||
                           agent.route_cursor + 1 >= agent.planned_route.size() ||
                           agent.planned_route[agent.route_cursor] != agent.current_zone_id;

        if (!need_replan) {
            const int next_hop = agent.planned_route[agent.route_cursor + 1];
            dsa::EdgeInfo edge{};
            if (!graph_.findEdge(agent.current_zone_id, next_hop, edge) || edge.blocked) {
                need_replan = true;
            }
        }

        if (need_replan) {
            if (!planRouteForAgent(agent, agent.destination_zone_id)) {
                // If target became unreachable (e.g. blocked path to food stall), reroute to open exit.
                double exit_cost = 0.0;
                const int exit_id = selectNearestReachableExit(agent.current_zone_id, exit_cost);
                if (exit_id >= 0 && exit_id != agent.destination_zone_id) {
                    agent.destination_zone_id = exit_id;
                    planRouteForAgent(agent, exit_id);
                }
            }
        }

        if (agent.route_cursor + 1 >= agent.planned_route.size()) {
            agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
            agent.accumulated_wait_time += dt;
            continue;
        }

        const int next_zone_id = agent.planned_route[agent.route_cursor + 1];
        dsa::EdgeInfo edge{};
        if (!graph_.findEdge(agent.current_zone_id, next_zone_id, edge) || edge.blocked) {
            agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
            agent.accumulated_wait_time += dt;
            continue;
        }

        if (edge.load >= edge.capacity) {
            // Pathway full: hold agent in current zone until edge capacity clears.
            agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
            agent.accumulated_wait_time += dt;
            ++congestion_events_;
            continue;
        }

        // Dispatch onto pathway.
        zone->current_occupancy = std::max(0, zone->current_occupancy - 1);
        graph_.setEdgeLoad(edge.from, edge.to, edge.load + 1, false);
        agent.pathway_from = edge.from;
        agent.pathway_to = edge.to;
        agent.movement_progress = 0.0;
        agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::MOVING;
    }
}

void SimulationEngine::processServiceZones(double dt_seconds) {
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        if (!z.isServiceZone() || z.closed) {
            z.service_accumulator = 0.0;
            continue;
        }

        if (z.queue.empty()) {
            z.service_accumulator = 0.0;
            continue;
        }

        z.service_accumulator += z.service_rate * (dt_seconds / 60.0);
        while (z.service_accumulator >= 1.0 && !z.queue.empty()) {
            int agent_id = -1;
            if (!z.dequeueAgent(agent_id)) {
                break;
            }
            z.service_accumulator -= 1.0;
            ++z.completed_service_count;

            const std::size_t* idx_ptr = agent_index_.search(agent_id);
            if (idx_ptr != nullptr) {
                Agent& agent = agents_[*idx_ptr];
                const double waited = std::max(0.0, simulation_time_ - agent.wait_start_time);
                agent.accumulated_wait_time += waited;
                z.total_wait_time += waited;
                ++z.wait_sample_count;
                total_completed_wait_time_ += waited;
                ++wait_sample_count_;

                agent.has_visited_activity = true;
                double exit_cost = 0.0;
                const int exit_id = selectNearestReachableExit(z.id, exit_cost);
                agent.destination_zone_id = exit_id;
                agent.final_goal_zone_id = exit_id;
                agent.state = (agent.priority >= 10) ? AgentState::EVACUATING : AgentState::EXITING;
                if (exit_id >= 0) {
                    planRouteForAgent(agent, exit_id);
                }
            }
        }
    }
}

void SimulationEngine::redirectAgentsFromClosedZone(int closed_zone_id) {
    ZoneState* closed_zone = getMutableZone(closed_zone_id);
    if (closed_zone == nullptr || !closed_zone->closed) {
        return;
    }

    // Drain any agents still queued inside the closed stall and redirect them cleanly.
    int queued_id = -1;
    while (closed_zone->dequeueAgent(queued_id)) {
        const std::size_t* idx_ptr = agent_index_.search(queued_id);
        if (idx_ptr != nullptr) {
            Agent& agent = agents_[*idx_ptr];
            const int fallback = selectFallbackServiceZoneId(closed_zone_id);
            agent.destination_zone_id = fallback;
            agent.state = AgentState::WAITING;
            if (fallback >= 0) {
                planRouteForAgent(agent, fallback);
            }
        }
    }

    // Redirect active agents heading toward the closed zone.
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& agent = agents_[i];
        if (agent.state != AgentState::COMPLETED &&
            agent.destination_zone_id == closed_zone_id) {
            const int fallback = selectFallbackServiceZoneId(closed_zone_id);
            agent.destination_zone_id = fallback;
            if (agent.pathway_from < 0 && fallback >= 0) {
                planRouteForAgent(agent, fallback);
            }
        }
    }
}

void SimulationEngine::triggerEmergencyEvacuation() {
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        if (!z.isExitZone()) {
            int queued_id = -1;
            while (z.dequeueAgent(queued_id)) {
                const std::size_t* idx_ptr = agent_index_.search(queued_id);
                if (idx_ptr != nullptr) {
                    Agent& a = agents_[*idx_ptr];
                    a.state = AgentState::EVACUATING;
                    a.priority = 10;
                    a.desired_speed = 2.2;
                }
            }
        }
    }

    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            continue;
        }
        a.priority = 10;
        a.desired_speed = 2.2;
        if (a.pathway_from < 0) {
            a.state = AgentState::EVACUATING;
            const ZoneState* dest = getZone(a.destination_zone_id);
            if (dest == nullptr || !dest->isExitZone()) {
                double cost = 0.0;
                const int exit_id = selectNearestReachableExit(a.current_zone_id, cost);
                a.destination_zone_id = exit_id;
                a.final_goal_zone_id = exit_id;
                if (exit_id >= 0) {
                    planRouteForAgent(a, exit_id);
                }
            }
        }
    }
}

void SimulationEngine::updateZoneStatusesAndEvents() {
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        z.updateStatus();
        if (z.status == ZoneStatus::CONGESTED || z.status == ZoneStatus::OVERLOADED) {
            ++congestion_events_;
        }
        max_zone_occupancy_ratio_seen_ =
            std::max(max_zone_occupancy_ratio_seen_, z.occupancyRatio());
    }
}

void SimulationEngine::checkCompletion() {
    if (simulation_time_ >= config_.duration_seconds) {
        status_ = SimulationStatus::COMPLETED;
        return;
    }
    const int spawned = static_cast<int>(agents_.size());
    if (spawned >= config_.total_population && completed_agents_count_ >= spawned) {
        status_ = SimulationStatus::COMPLETED;
    }
}

int SimulationEngine::selectEntranceZoneId() {
    if (entrance_ids_.empty()) {
        return zones_.empty() ? -1 : zones_[0].id;
    }
    const int idx = rng_.nextInt(0, static_cast<int>(entrance_ids_.size()) - 1);
    return entrance_ids_[static_cast<std::size_t>(idx)];
}

int SimulationEngine::selectInitialDestinationZoneId(int entrance_id) {
    dsa::DynamicArray<int> candidates(activity_ids_.size());
    for (std::size_t i = 0; i < activity_ids_.size(); ++i) {
        const ZoneState* z = getZone(activity_ids_[i]);
        if (z != nullptr && !z->closed && z->id != entrance_id) {
            const dsa::PathResult path = dsa::dijkstra(graph_, entrance_id, z->id);
            if (path.found) {
                candidates.pushBack(z->id);
            }
        }
    }
    if (!candidates.empty()) {
        const int idx = rng_.nextInt(0, static_cast<int>(candidates.size()) - 1);
        return candidates[static_cast<std::size_t>(idx)];
    }
    double cost = 0.0;
    return selectNearestReachableExit(entrance_id, cost);
}

int SimulationEngine::selectFallbackServiceZoneId(int excluded_zone_id) {
    dsa::DynamicArray<int> open_stalls;
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        if (z.id != excluded_zone_id && !z.closed &&
            (z.zone_type == SimZoneType::FOOD_STALL || z.zone_type == SimZoneType::TICKET_COUNTER ||
             z.zone_type == SimZoneType::STAGE || z.zone_type == SimZoneType::ARENA)) {
            open_stalls.pushBack(z.id);
        }
    }
    if (!open_stalls.empty()) {
        const int idx = rng_.nextInt(0, static_cast<int>(open_stalls.size()) - 1);
        return open_stalls[static_cast<std::size_t>(idx)];
    }
    double cost = 0.0;
    return selectNearestReachableExit(excluded_zone_id, cost);
}

int SimulationEngine::selectNearestReachableExit(int from_zone_id, double& out_cost) const {
    int best_exit = -1;
    double best_cost = std::numeric_limits<double>::infinity();
    for (std::size_t i = 0; i < exit_ids_.size(); ++i) {
        const int exit_id = exit_ids_[i];
        const ZoneState* exit_zone = getZone(exit_id);
        if (exit_zone == nullptr || exit_zone->closed) {
            continue;
        }
        const dsa::PathResult path = dsa::dijkstra(graph_, from_zone_id, exit_id);
        if (path.found && path.total_cost < best_cost) {
            best_cost = path.total_cost;
            best_exit = exit_id;
        }
    }
    out_cost = best_cost;
    return best_exit;
}

bool SimulationEngine::planRouteForAgent(Agent& agent, int target_zone_id) {
    if (agent.current_zone_id < 0 || target_zone_id < 0) {
        return false;
    }
    const dsa::PathResult path = dsa::dijkstra(graph_, agent.current_zone_id, target_zone_id);
    if (!path.found) {
        agent.planned_route.clear();
        agent.route_cursor = 0;
        return false;
    }
    agent.planned_route = path.path;
    agent.route_cursor = 0;
    return true;
}

ZoneState* SimulationEngine::getMutableZone(int zone_id) noexcept {
    const std::size_t* idx_ptr = zone_index_.search(zone_id);
    if (idx_ptr == nullptr) {
        return nullptr;
    }
    return &zones_[*idx_ptr];
}

const ZoneState* SimulationEngine::getZone(int zone_id) const noexcept {
    const std::size_t* idx_ptr = zone_index_.search(zone_id);
    if (idx_ptr == nullptr) {
        return nullptr;
    }
    return &zones_[*idx_ptr];
}

const ZoneState* SimulationEngine::findZone(int zone_id) const noexcept {
    return getZone(zone_id);
}

const Agent* SimulationEngine::findAgent(int agent_id) const noexcept {
    const std::size_t* idx_ptr = agent_index_.search(agent_id);
    if (idx_ptr == nullptr) {
        return nullptr;
    }
    return &agents_[*idx_ptr];
}

SimulationStateSnapshot SimulationEngine::getStateSnapshot() const {
    SimulationStateSnapshot snap;
    snap.schema_version = kSnapshotSchemaVersion;
    snap.simulation_id = config_.simulation_id;
    snap.simulation_status = simulationStatusToString(status_);
    snap.simulation_time = simulation_time_;
    snap.elapsed_ticks = elapsed_ticks_;
    snap.venue_template = venueTemplateToString(config_.venue_template);
    snap.scenario = scenarioTypeToString(config_.scenario);
    snap.random_seed = config_.random_seed;

    dsa::HashTable<int, int> zone_queue_counts(zones_.size() * 2 + 8);
    dsa::HashTable<int, int> zone_occ_counts(zones_.size() * 2 + 8);

    int total_waiting = 0;
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        const Agent& a = agents_[i];
        AgentSnapshot as;
        as.id = a.id;
        as.current_zone_id = a.current_zone_id;
        as.destination_zone_id = a.destination_zone_id;
        as.agent_state = agentStateToString(a.state);
        as.pathway_from = a.pathway_from;
        as.pathway_to = a.pathway_to;
        as.movement_progress = a.movement_progress;
        as.priority = a.priority;

        if (a.pathway_from >= 0 && a.pathway_to >= 0) {
            const ZoneState* src = getZone(a.pathway_from);
            const ZoneState* dst = getZone(a.pathway_to);
            if (src != nullptr && dst != nullptr) {
                const double dx = dst->x - src->x;
                const double dy = dst->y - src->y;
                const double len = std::hypot(dx, dy);
                const double t = std::clamp(a.movement_progress, 0.0, 1.0);
                if (len > 1e-6) {
                    const double nx = -dy / len;
                    const double ny = dx / len;
                    // Keep opposing traffic in separate lanes and spread agents slightly.
                    const double lane_offset = 0.65 + 0.30 * static_cast<double>((a.id % 3) - 1);
                    as.x = src->x + dx * t + nx * lane_offset;
                    as.y = src->y + dy * t + ny * lane_offset;
                    as.heading = std::atan2(dy, dx);
                } else {
                    as.x = src->x;
                    as.y = src->y;
                    as.heading = 0.0;
                }
            }
        } else {
            const ZoneState* curr_zone = getZone(a.current_zone_id);
            if (curr_zone != nullptr) {
                if (a.state == AgentState::QUEUED) {
                    int* q_ptr = zone_queue_counts.search(curr_zone->id);
                    const int slot = (q_ptr != nullptr) ? *q_ptr : 0;
                    zone_queue_counts.insert(curr_zone->id, slot + 1);
                    const int col = slot % 4;
                    const int row = slot / 4;
                    as.x = curr_zone->x - 1.8 - static_cast<double>(col) * 0.9;
                    as.y = curr_zone->y + 1.6 + static_cast<double>(row) * 0.9;
                    as.heading = -0.35; // Facing toward the service counter.
                } else {
                    int* o_ptr = zone_occ_counts.search(curr_zone->id);
                    const int slot = (o_ptr != nullptr) ? *o_ptr : 0;
                    zone_occ_counts.insert(curr_zone->id, slot + 1);
                    const double radius =
                        (a.state == AgentState::COMPLETED)
                            ? 0.0
                            : std::min(3.6, 0.72 * std::sqrt(static_cast<double>(slot + 1)));
                    const double theta =
                        static_cast<double>(slot + (a.id % 5)) * 2.399963229728653;
                    as.x = curr_zone->x + radius * std::cos(theta);
                    as.y = curr_zone->y + radius * std::sin(theta);

                    const ZoneState* dest = getZone(a.destination_zone_id);
                    if (dest != nullptr && dest->id != curr_zone->id) {
                        as.heading = std::atan2(dest->y - as.y, dest->x - as.x);
                    } else {
                        as.heading = theta;
                    }
                }
            }
        }

        snap.agents.pushBack(std::move(as));

        if (a.state == AgentState::QUEUED || a.state == AgentState::WAITING) {
            ++total_waiting;
        }
    }

    double max_occ_ratio = 0.0;
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        ZoneSnapshot zs;
        zs.id = z.id;
        zs.name = z.name;
        zs.zone_type = simZoneTypeToString(z.zone_type);
        zs.x = z.x;
        zs.y = z.y;
        zs.capacity = z.max_capacity;
        zs.occupancy = z.current_occupancy;
        zs.occupancy_ratio = z.occupancyRatio();
        zs.queue_length = z.currentQueueLength();
        zs.average_wait_time = z.averageWaitTime();
        zs.service_rate = z.service_rate;
        zs.status = zoneStatusToString(z.status);
        max_occ_ratio = std::max(max_occ_ratio, zs.occupancy_ratio);
        snap.zones.pushBack(std::move(zs));

        if (graph_.hasVertex(z.id)) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(z.id);
            for (std::size_t j = 0; j < edges.size(); ++j) {
                snap.pathways.pushBack(PathwayState::fromEdgeInfo(edges[j]));
            }
        }
    }

    const int spawned = static_cast<int>(agents_.size());
    snap.metrics.total_agents = config_.total_population;
    snap.metrics.spawned_agents = spawned;
    snap.metrics.active_agents = spawned - completed_agents_count_;
    snap.metrics.completed_agents = completed_agents_count_;
    snap.metrics.total_waiting = total_waiting;
    snap.metrics.average_wait_time =
        wait_sample_count_ > 0
            ? total_completed_wait_time_ / static_cast<double>(wait_sample_count_)
            : 0.0;
    snap.metrics.maximum_zone_occupancy_ratio =
        std::max(max_occ_ratio, max_zone_occupancy_ratio_seen_);
    snap.metrics.throughput =
        simulation_time_ > 0.0
            ? static_cast<double>(completed_agents_count_) / (simulation_time_ / 60.0)
            : 0.0;
    snap.metrics.congestion_events = congestion_events_;

    return snap;
}

SimulationResults SimulationEngine::getFinalResults() const {
    const SimulationStateSnapshot snap = getStateSnapshot();
    SimulationResults res;
    res.schema_version = snap.schema_version;
    res.simulation_id = snap.simulation_id;
    res.simulation_status = snap.simulation_status;
    res.venue_template = snap.venue_template;
    res.scenario = snap.scenario;
    res.random_seed = snap.random_seed;
    res.simulation_time = snap.simulation_time;
    res.elapsed_ticks = snap.elapsed_ticks;
    res.completed = (status_ == SimulationStatus::COMPLETED);
    res.metrics = snap.metrics;
    res.zones = snap.zones;
    return res;
}

} // namespace crowdflow::sim
