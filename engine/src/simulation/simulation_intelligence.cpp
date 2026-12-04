#include "simulation/simulation_engine.hpp"

#include "algorithms/graph_algorithms.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <sstream>

namespace crowdflow::sim {

namespace {

struct AdaptiveCostContext {
    const SimulationEngine* engine = nullptr;
    const dsa::DynamicArray<ZoneState>* zones = nullptr;
    const dsa::HashTable<int, std::size_t>* zone_index = nullptr;
    const RouteCostModel* model = nullptr;
    int agent_priority = 0;
    int final_target_zone_id = -1;
    bool strict_capacity = true;

    [[nodiscard]] const ZoneState* findZone(int zone_id) const noexcept {
        if (zone_index == nullptr || zones == nullptr) {
            return nullptr;
        }
        const std::size_t* idx = zone_index->search(zone_id);
        return (idx != nullptr) ? &((*zones)[*idx]) : nullptr;
    }
};

bool evaluateAdaptiveEdgeCost(const dsa::EdgeInfo& edge, void* raw_ctx, double& out_cost) {
    const auto* ctx = static_cast<const AdaptiveCostContext*>(raw_ctx);
    if (edge.blocked) {
        return false;
    }
    if (ctx->engine != nullptr &&
        ctx->engine->isEdgeEmergencyOnly(edge.from, edge.to) &&
        ctx->agent_priority < 10) {
        return false;
    }

    const ZoneState* dst = ctx->findZone(edge.to);
    if (dst != nullptr) {
        if (dst->hazardous) {
            return false;
        }
        if (dst->closed && edge.to != ctx->final_target_zone_id) {
            return false;
        }
    }

    const double load_ratio = edge.capacity > 0
                                  ? static_cast<double>(edge.load) / static_cast<double>(edge.capacity)
                                  : 0.0;
    if (edge.capacity > 0 && edge.load >= edge.capacity) {
        if (ctx->strict_capacity) {
            return false;
        }
    }

    const RouteCostModel& m = *(ctx->model);
    const double dst_occ_ratio = dst != nullptr ? dst->occupancyRatio() : 0.0;

    // Composite route_cost = distance_cost + congestion_penalty + capacity_penalty + safety_penalty.
    const double distance_cost = edge.distance * m.distance_weight;
    const double congestion_penalty = edge.distance * (m.congestion_weight * 0.04) * (load_ratio * load_ratio);
    double capacity_penalty = 0.0;
    if (load_ratio >= 0.65) {
        capacity_penalty += m.capacity_weight * (load_ratio - 0.55);
    }
    if (edge.capacity > 0 && edge.load >= edge.capacity && !ctx->strict_capacity) {
        capacity_penalty += 250.0;
    }
    if (dst_occ_ratio >= 0.75) {
        capacity_penalty += m.zone_occupancy_weight * (dst_occ_ratio - 0.50);
    }
    double safety_penalty = 0.0;
    if (dst != nullptr && dst->arrivals_restricted && edge.to == ctx->final_target_zone_id) {
        safety_penalty += m.safety_penalty * 0.5;
    }

    out_cost = std::max(0.01, distance_cost + congestion_penalty + capacity_penalty + safety_penalty);
    return true;
}

std::string classifyDensityLevel(double occ_ratio,
                                 bool closed,
                                 bool hazardous,
                                 const DensityThresholds& t) {
    if (hazardous || closed) {
        return "CLOSED";
    }
    if (occ_ratio >= t.critical_ratio) {
        return "CRITICAL";
    }
    if (occ_ratio >= t.high_ratio) {
        return "HIGH";
    }
    if (occ_ratio >= t.elevated_ratio) {
        return "ELEVATED";
    }
    return "NORMAL";
}

bool routesEqual(const dsa::DynamicArray<int>& a, const dsa::DynamicArray<int>& b) noexcept {
    if (a.size() != b.size()) {
        return false;
    }
    for (std::size_t i = 0; i < a.size(); ++i) {
        if (a[i] != b[i]) {
            return false;
        }
    }
    return true;
}

bool routeUsesEdge(const dsa::DynamicArray<int>& route,
                   std::size_t cursor,
                   int u,
                   int v) noexcept {
    for (std::size_t i = cursor; i + 1 < route.size(); ++i) {
        if ((route[i] == u && route[i + 1] == v) || (route[i] == v && route[i + 1] == u)) {
            return true;
        }
    }
    return false;
}

} // namespace

std::uint64_t SimulationEngine::encodeEdgeKey(int from_zone, int to_zone) noexcept {
    return (static_cast<std::uint64_t>(static_cast<std::uint32_t>(from_zone)) << 32) |
           static_cast<std::uint32_t>(to_zone);
}

bool SimulationEngine::isEdgeEmergencyOnly(int from_zone, int to_zone) const noexcept {
    const bool* flag = emergency_only_edges_.search(encodeEdgeKey(from_zone, to_zone));
    return flag != nullptr && *flag;
}

void SimulationEngine::resetIntelligenceState() {
    emergency_only_edges_.clear();
    alert_trackers_.clear();
    congestion_records_.clear();
    routing_decisions_.clear();
    obstruction_events_.clear();
    queue_recommendations_.clear();
    density_trends_.clear();
    applied_recommendations_.clear();
    next_alert_seq_ = 1;
    next_routing_seq_ = 1;
    next_obstruction_seq_ = 1;
    congestion_detected_since_recalc_ = false;
    emergency_state_ = EmergencyStateSnapshot{};
    thresholds_ = DensityThresholds{};
    route_cost_model_ = RouteCostModel{};
}

double SimulationEngine::computeRouteCost(const dsa::DynamicArray<int>& route,
                                          int priority) const {
    if (route.size() < 2) {
        return 0.0;
    }
    AdaptiveCostContext ctx{
        this,
        &zones_,
        &zone_index_,
        &route_cost_model_,
        priority,
        route[route.size() - 1],
        false,
    };
    double sum = 0.0;
    for (std::size_t i = 0; i + 1 < route.size(); ++i) {
        dsa::EdgeInfo edge{};
        if (!graph_.findEdge(route[i], route[i + 1], edge) || edge.blocked) {
            return std::numeric_limits<double>::infinity();
        }
        double c = 0.0;
        if (!evaluateAdaptiveEdgeCost(edge, &ctx, c)) {
            return std::numeric_limits<double>::infinity();
        }
        sum += c;
    }
    return sum;
}

double SimulationEngine::computeRouteDistance(const dsa::DynamicArray<int>& route) const {
    if (route.size() < 2) {
        return 0.0;
    }
    double dist = 0.0;
    for (std::size_t i = 0; i + 1 < route.size(); ++i) {
        dsa::EdgeInfo edge{};
        if (!graph_.findEdge(route[i], route[i + 1], edge)) {
            return dist;
        }
        dist += edge.distance;
    }
    return dist;
}

bool SimulationEngine::planRouteForAgent(Agent& agent, int target_zone_id, bool use_adaptive) {
    if (agent.current_zone_id < 0 || target_zone_id < 0) {
        return false;
    }
    if (!use_adaptive) {
        const dsa::PathResult path = dsa::dijkstra(graph_, agent.current_zone_id, target_zone_id);
        if (!path.found) {
            agent.planned_route.clear();
            agent.route_cursor = 0;
            return false;
        }
        agent.planned_route = path.path;
        agent.route_cursor = 0;
        agent.stranded = false;
        return true;
    }

    AdaptiveCostContext ctx{
        this,
        &zones_,
        &zone_index_,
        &route_cost_model_,
        agent.priority,
        target_zone_id,
        true,
    };
    dsa::PathResult path = dsa::dijkstraWeighted(
        graph_, agent.current_zone_id, target_zone_id, evaluateAdaptiveEdgeCost, &ctx);

    // For evacuating or forced reroutes, retry allowing near-full open non-blocked corridors.
    if (!path.found) {
        ctx.strict_capacity = false;
        path = dsa::dijkstraWeighted(
            graph_, agent.current_zone_id, target_zone_id, evaluateAdaptiveEdgeCost, &ctx);
    }

    if (!path.found) {
        agent.planned_route.clear();
        agent.route_cursor = 0;
        return false;
    }
    agent.planned_route = path.path;
    agent.route_cursor = 0;
    agent.stranded = false;
    return true;
}

int SimulationEngine::selectBalancedEvacuationExit(int from_zone_id,
                                                   int priority,
                                                   const dsa::HashTable<int, int>& assigned_counts,
                                                   double& out_cost) const {
    int best_exit = -1;
    double best_score = std::numeric_limits<double>::infinity();

    AdaptiveCostContext ctx{
        this,
        &zones_,
        &zone_index_,
        &route_cost_model_,
        priority,
        -1,
        false,
    };

    for (std::size_t i = 0; i < exit_ids_.size(); ++i) {
        const int exit_id = exit_ids_[i];
        const ZoneState* ez = getZone(exit_id);
        if (ez == nullptr || ez->closed || ez->hazardous) {
            continue;
        }
        ctx.final_target_zone_id = exit_id;
        const dsa::PathResult path = dsa::dijkstraWeighted(
            graph_, from_zone_id, exit_id, evaluateAdaptiveEdgeCost, &ctx);
        if (!path.found) {
            continue;
        }

        const int* assigned_ptr = assigned_counts.search(exit_id);
        const int assigned = (assigned_ptr != nullptr) ? *assigned_ptr : 0;
        const double cap = std::max(1.0, static_cast<double>(ez->max_capacity));
        const double occ_ratio = ez->occupancyRatio();
        const double assigned_ratio = static_cast<double>(assigned) / (cap * 0.25 + 10.0);

        // Balance distance/congestion route cost against exit capacity and current evacuation demand.
        const double score = path.total_cost + occ_ratio * 35.0 + assigned_ratio * 45.0;
        if (score < best_score) {
            best_score = score;
            best_exit = exit_id;
        }
    }

    out_cost = best_score;
    return best_exit;
}

void SimulationEngine::updateFlowAndTrendTelemetry(double dt_seconds) {
    const double per_min_scale = dt_seconds > 0.0 ? (60.0 / dt_seconds) : 0.0;
    const double alpha = 0.35;

    double peak_occ_pct = 0.0;
    double sum_occ_pct = 0.0;
    int highest_zone_id = -1;
    std::string highest_zone_name;

    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        if (dt_seconds > 0.0) {
            const double inst_in = static_cast<double>(z.inflow_count_step) * per_min_scale;
            const double inst_out = static_cast<double>(z.outflow_count_step) * per_min_scale;
            z.inflow_rate_per_min = (1.0 - alpha) * z.inflow_rate_per_min + alpha * inst_in;
            z.outflow_rate_per_min = (1.0 - alpha) * z.outflow_rate_per_min + alpha * inst_out;

            const double inst_growth =
                static_cast<double>(z.current_occupancy - z.prev_occupancy) * per_min_scale;
            z.occupancy_growth_rate_per_min =
                (1.0 - alpha) * z.occupancy_growth_rate_per_min + alpha * inst_growth;

            const int cur_q = z.currentQueueLength();
            const double q_growth =
                static_cast<double>(cur_q - z.prev_queue_length) * per_min_scale;
            z.queue_growth_rate_per_min =
                (1.0 - alpha) * z.queue_growth_rate_per_min + alpha * q_growth;
            z.prev_queue_length = cur_q;

            if (z.occupancyRatio() >= thresholds_.elevated_ratio || z.status != ZoneStatus::OPEN) {
                z.time_above_warning_s += dt_seconds;
            }
        }

        z.inflow_count_step = 0;
        z.outflow_count_step = 0;
        z.prev_occupancy = z.current_occupancy;

        const double occ_pct = z.occupancyRatio() * 100.0;
        sum_occ_pct += occ_pct;
        if (occ_pct >= peak_occ_pct) {
            peak_occ_pct = occ_pct;
            highest_zone_id = z.id;
            highest_zone_name = z.name;
        }
    }

    if (elapsed_ticks_ == 0 || (elapsed_ticks_ % 3 == 0)) {
        DensityTrendSample sample;
        sample.tick = elapsed_ticks_;
        sample.simulation_time = simulation_time_;
        sample.peak_occupancy_pct = peak_occ_pct;
        sample.mean_occupancy_pct = zones_.empty() ? 0.0 : (sum_occ_pct / static_cast<double>(zones_.size()));
        sample.active_agents = static_cast<int>(agents_.size()) - completed_agents_count_;

        int total_wait = 0;
        for (std::size_t i = 0; i < agents_.size(); ++i) {
            if (agents_[i].state == AgentState::QUEUED || agents_[i].state == AgentState::WAITING) {
                ++total_wait;
            }
        }
        sample.total_waiting = total_wait;
        sample.highest_density_zone_id = highest_zone_id;
        sample.highest_density_zone_name = highest_zone_name;

        if (density_trends_.size() >= 120) {
            // Keep compact bounded trend window without unbounded payload growth.
            for (std::size_t i = 1; i < density_trends_.size(); ++i) {
                density_trends_[i - 1] = std::move(density_trends_[i]);
            }
            density_trends_[density_trends_.size() - 1] = std::move(sample);
        } else {
            density_trends_.pushBack(std::move(sample));
        }
    }
}

void SimulationEngine::resolveAlertByKey(const std::string& key) {
    AlertTracker* tracker = alert_trackers_.search(key);
    if (tracker == nullptr) {
        return;
    }
    tracker->consecutive_ticks = 0;
    if (tracker->cooldown_remaining > 0) {
        --tracker->cooldown_remaining;
    }
    if (tracker->active && tracker->record_index < congestion_records_.size()) {
        congestion_records_[tracker->record_index].resolution_status = "RESOLVED";
        congestion_records_[tracker->record_index].resolved_time = simulation_time_;
        tracker->active = false;
        tracker->cooldown_remaining = thresholds_.alert_cooldown_ticks;
    }
}

void SimulationEngine::evaluateZoneAlert(const std::string& key,
                                         const ZoneState& z,
                                         bool triggered,
                                         const std::string& severity,
                                         const std::string& reason_code,
                                         const std::string& explanation,
                                         const std::string& response,
                                         double score) {
    AlertTracker* tracker = alert_trackers_.search(key);
    if (tracker == nullptr) {
        alert_trackers_.insert(key, AlertTracker{});
        tracker = alert_trackers_.search(key);
    }
    if (!triggered) {
        if (tracker->active) {
            // Hysteresis check before auto-resolving occupancy alerts.
            if (z.occupancyRatio() < std::max(0.0, thresholds_.high_ratio - thresholds_.recovery_hysteresis) &&
                z.status == ZoneStatus::OPEN) {
                resolveAlertByKey(key);
            }
        } else {
            tracker->consecutive_ticks = 0;
            if (tracker->cooldown_remaining > 0) {
                --tracker->cooldown_remaining;
            }
        }
        return;
    }

    if (tracker->active) {
        // Update live telemetry on active alert without duplicating alerts on every tick.
        if (tracker->record_index < congestion_records_.size()) {
            CongestionEventRecord& rec = congestion_records_[tracker->record_index];
            rec.occupancy_pct = z.occupancyRatio() * 100.0;
            rec.queue_length = z.currentQueueLength();
            rec.inflow_rate = z.inflow_rate_per_min;
            rec.outflow_rate = z.outflow_rate_per_min;
            rec.congestion_score = score;
        }
        return;
    }

    if (tracker->cooldown_remaining > 0) {
        --tracker->cooldown_remaining;
        return;
    }

    ++tracker->consecutive_ticks;
    const int required = (severity == "CRITICAL") ? 1 : thresholds_.persistence_ticks;
    if (tracker->consecutive_ticks < required) {
        return;
    }

    CongestionEventRecord rec;
    rec.event_id = "CE-" + std::to_string(next_alert_seq_++);
    rec.venue_id = venueTemplateToString(config_.venue_template);
    rec.entity_type = "ZONE";
    rec.entity_id = z.id;
    rec.entity_name = z.name;
    rec.severity = severity;
    rec.detection_time = simulation_time_;
    rec.detection_tick = elapsed_ticks_;
    rec.reason_code = reason_code;
    rec.reason_explanation = explanation;
    rec.recommended_response = response;
    rec.resolution_status = "ACTIVE";
    rec.occupancy_pct = z.occupancyRatio() * 100.0;
    rec.queue_length = z.currentQueueLength();
    rec.inflow_rate = z.inflow_rate_per_min;
    rec.outflow_rate = z.outflow_rate_per_min;
    rec.congestion_score = score;

    tracker->active = true;
    tracker->record_index = congestion_records_.size();
    congestion_records_.pushBack(std::move(rec));
    ++congestion_events_;
    congestion_detected_since_recalc_ = true;
}

void SimulationEngine::evaluatePathwayAlert(const std::string& key,
                                            const dsa::EdgeInfo& edge,
                                            bool triggered,
                                            const std::string& severity,
                                            const std::string& reason_code,
                                            const std::string& explanation,
                                            const std::string& response,
                                            double score) {
    AlertTracker* tracker = alert_trackers_.search(key);
    if (tracker == nullptr) {
        alert_trackers_.insert(key, AlertTracker{});
        tracker = alert_trackers_.search(key);
    }
    const double load_ratio =
        edge.capacity > 0 ? static_cast<double>(edge.load) / static_cast<double>(edge.capacity) : 0.0;

    if (!triggered) {
        if (tracker->active &&
            load_ratio < std::max(0.0, thresholds_.pathway_congested_ratio - thresholds_.recovery_hysteresis)) {
            resolveAlertByKey(key);
        } else if (!tracker->active) {
            tracker->consecutive_ticks = 0;
            if (tracker->cooldown_remaining > 0) {
                --tracker->cooldown_remaining;
            }
        }
        return;
    }

    if (tracker->active) {
        if (tracker->record_index < congestion_records_.size()) {
            CongestionEventRecord& rec = congestion_records_[tracker->record_index];
            rec.load_pct = load_ratio * 100.0;
            rec.congestion_score = score;
        }
        return;
    }

    if (tracker->cooldown_remaining > 0) {
        --tracker->cooldown_remaining;
        return;
    }

    ++tracker->consecutive_ticks;
    const int required = (severity == "CRITICAL") ? 1 : thresholds_.persistence_ticks;
    if (tracker->consecutive_ticks < required) {
        return;
    }

    const ZoneState* u = getZone(edge.from);
    const ZoneState* v = getZone(edge.to);
    CongestionEventRecord rec;
    rec.event_id = "CE-" + std::to_string(next_alert_seq_++);
    rec.venue_id = venueTemplateToString(config_.venue_template);
    rec.entity_type = "PATHWAY";
    rec.entity_id = edge.from;
    rec.pathway_from = edge.from;
    rec.pathway_to = edge.to;
    rec.entity_name =
        (u != nullptr ? u->name : std::to_string(edge.from)) + " -> " +
        (v != nullptr ? v->name : std::to_string(edge.to));
    rec.severity = severity;
    rec.detection_time = simulation_time_;
    rec.detection_tick = elapsed_ticks_;
    rec.reason_code = reason_code;
    rec.reason_explanation = explanation;
    rec.recommended_response = response;
    rec.resolution_status = "ACTIVE";
    rec.load_pct = load_ratio * 100.0;
    rec.congestion_score = score;

    tracker->active = true;
    tracker->record_index = congestion_records_.size();
    congestion_records_.pushBack(std::move(rec));
    ++congestion_events_;
    congestion_detected_since_recalc_ = true;
}

void SimulationEngine::updateCongestionDetection(double /*dt_seconds*/) {
    // Single O(A) aggregation pass over agents for per-zone speed & stationary counts.
    dsa::HashTable<int, double> zone_speed_sum(zones_.size() * 2 + 8);
    dsa::HashTable<int, int> zone_agent_cnt(zones_.size() * 2 + 8);
    dsa::HashTable<int, int> zone_waiting_cnt(zones_.size() * 2 + 8);

    for (std::size_t i = 0; i < agents_.size(); ++i) {
        const Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            continue;
        }
        const int zid = (a.pathway_from >= 0) ? a.pathway_from : a.current_zone_id;
        const double* s_ptr = zone_speed_sum.search(zid);
        zone_speed_sum.insert(zid, (s_ptr != nullptr ? *s_ptr : 0.0) + a.last_effective_speed);
        const int* c_ptr = zone_agent_cnt.search(zid);
        zone_agent_cnt.insert(zid, (c_ptr != nullptr ? *c_ptr : 0) + 1);
        if (a.state == AgentState::WAITING || a.state == AgentState::QUEUED) {
            const int* w_ptr = zone_waiting_cnt.search(zid);
            zone_waiting_cnt.insert(zid, (w_ptr != nullptr ? *w_ptr : 0) + 1);
        }
    }

    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        const double occ_ratio = z.occupancyRatio();
        const double q_ratio =
            z.queue_capacity > 0
                ? static_cast<double>(z.currentQueueLength()) / static_cast<double>(z.queue_capacity)
                : 0.0;
        const int* cnt_ptr = zone_agent_cnt.search(z.id);
        const int* wait_ptr = zone_waiting_cnt.search(z.id);
        const double* spd_ptr = zone_speed_sum.search(z.id);
        const int active_cnt = (cnt_ptr != nullptr) ? *cnt_ptr : 0;
        const int waiting_cnt = (wait_ptr != nullptr) ? *wait_ptr : 0;
        const double avg_speed = active_cnt > 0 && spd_ptr != nullptr
                                     ? (*spd_ptr / static_cast<double>(active_cnt))
                                     : 0.0;

        const double score = std::min(100.0, occ_ratio * 65.0 + q_ratio * 35.0);
        const std::string zkey = "Z:" + std::to_string(z.id);

        if (occ_ratio >= 1.0 && !z.closed && !z.hazardous) {
            evaluateZoneAlert(
                zkey, z, true, "CRITICAL", "OVER_CAPACITY",
                z.name + " reached " + std::to_string(z.current_occupancy) + "/" +
                    std::to_string(z.max_capacity) + " capacity (" +
                    std::to_string(static_cast<int>(occ_ratio * 100.0)) + "%).",
                "Redirect incoming visitors to alternative zones and monitor nearby corridors.",
                score);
        } else if (z.queue_capacity > 0 && (q_ratio >= 0.90 || z.overflow_events > 0) &&
                   waiting_cnt >= 2) {
            evaluateZoneAlert(
                zkey, z, true, q_ratio >= 1.0 ? "CRITICAL" : "HIGH", "QUEUE_SPILLOVER",
                "Queue at " + z.name + " is at " + std::to_string(z.currentQueueLength()) + "/" +
                    std::to_string(z.queue_capacity) + " with waiting spillover.",
                "Apply queue redistribution or throttle arrivals to this service zone.",
                score);
        } else if (occ_ratio >= thresholds_.high_ratio) {
            const std::string sev =
                (z.zone_type == SimZoneType::ENTRANCE || z.isExitZone()) ? "HIGH" : "HIGH";
            const std::string code =
                (z.zone_type == SimZoneType::ENTRANCE || z.isExitZone())
                    ? "ENTRANCE_EXIT_BOTTLENECK"
                    : "HIGH_DENSITY";
            evaluateZoneAlert(
                zkey, z, true, sev, code,
                z.name + " occupancy exceeded " +
                    std::to_string(static_cast<int>(thresholds_.high_ratio * 100.0)) + "% (" +
                    std::to_string(static_cast<int>(occ_ratio * 100.0)) + "%).",
                "Engage adaptive routing to divert arrivals onto lower-load corridors.",
                score);
        } else if (z.occupancy_growth_rate_per_min >= 18.0 && occ_ratio >= 0.25) {
            evaluateZoneAlert(
                zkey, z, true, "WARNING", "RAPID_OCCUPANCY_GROWTH",
                z.name + " occupancy is rising at +" +
                    std::to_string(static_cast<int>(z.occupancy_growth_rate_per_min)) +
                    " agents/min.",
                "Monitor upstream inflows and pre-activate congestion-aware routing.",
                score);
        } else if (z.inflow_rate_per_min > std::max(8.0, z.outflow_rate_per_min * 1.5) &&
                   occ_ratio >= thresholds_.elevated_ratio) {
            evaluateZoneAlert(
                zkey, z, true, "WARNING", "IMBALANCED_FLOW",
                z.name + " inflow (" + std::to_string(static_cast<int>(z.inflow_rate_per_min)) +
                    "/min) exceeds outflow (" +
                    std::to_string(static_cast<int>(z.outflow_rate_per_min)) + "/min).",
                "Monitor accumulation and prepare diversion before capacity saturates.",
                score);
        } else if (waiting_cnt >= 5 && active_cnt >= 6 &&
                   avg_speed < thresholds_.slow_speed_ratio * 1.25) {
            evaluateZoneAlert(
                zkey, z, true, "WARNING", "STATIONARY_ACCUMULATION",
                std::to_string(waiting_cnt) + " waiting visitors stalled inside " + z.name + ".",
                "Inspect blocked adjacent corridors or service throughput.",
                score);
        } else if (active_cnt >= 6 && avg_speed > 0.05 &&
                   avg_speed < thresholds_.slow_speed_ratio * 1.25) {
            evaluateZoneAlert(
                zkey, z, true, "WARNING", "SLOW_MOVING_CROWD",
                "Crowd speed around " + z.name + " dropped below threshold (" +
                    std::to_string(avg_speed).substr(0, 4) + " m/s).",
                "Reduce upstream inflow or divert traffic around congested walkways.",
                score);
        } else {
            evaluateZoneAlert(zkey, z, false, "INFO", "", "", "", score);
        }

        if (graph_.hasVertex(z.id)) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(z.id);
            for (std::size_t j = 0; j < edges.size(); ++j) {
                const dsa::EdgeInfo& e = edges[j];
                const double load_ratio =
                    e.capacity > 0 ? static_cast<double>(e.load) / static_cast<double>(e.capacity) : 0.0;
                const std::string ekey =
                    "P:" + std::to_string(e.from) + "->" + std::to_string(e.to);
                const bool p_congested =
                    !e.blocked &&
                    (load_ratio >= thresholds_.pathway_congested_ratio ||
                     (e.capacity > 0 && e.load >= e.capacity));
                if (p_congested) {
                    evaluatePathwayAlert(
                        ekey, e, true, load_ratio >= 0.95 ? "HIGH" : "WARNING",
                        "PATHWAY_BOTTLENECK",
                        "Corridor load reached " + std::to_string(e.load) + "/" +
                            std::to_string(e.capacity) + " (" +
                            std::to_string(static_cast<int>(load_ratio * 100.0)) + "%).",
                        "Adaptive weighted Dijkstra rerouting diverting upstream agents.",
                        std::min(100.0, load_ratio * 100.0));
                } else {
                    evaluatePathwayAlert(ekey, e, false, "INFO", "", "", "", load_ratio * 100.0);
                }
            }
        }
    }
}

void SimulationEngine::updateAdaptiveRouting(const std::string& trigger_reason,
                                             bool force_recalc) {
    // Check whether any corridor currently exceeds congestion threshold unless forced.
    bool any_pathway_congested = force_recalc;
    if (!any_pathway_congested) {
        for (std::size_t i = 0; i < zones_.size(); ++i) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(zones_[i].id);
            for (std::size_t j = 0; j < edges.size(); ++j) {
                const dsa::EdgeInfo& e = edges[j];
                if (e.blocked) {
                    any_pathway_congested = true;
                    break;
                }
                const double lr =
                    e.capacity > 0 ? static_cast<double>(e.load) / static_cast<double>(e.capacity) : 0.0;
                if (lr >= thresholds_.pathway_congested_ratio) {
                    any_pathway_congested = true;
                    break;
                }
            }
            if (any_pathway_congested) {
                break;
            }
        }
    }
    if (!any_pathway_congested) {
        return;
    }

    // Group identical (from -> to, new_route) reroutes emitted in this pass to avoid alert spam.
    dsa::HashTable<std::string, std::size_t> batch_decision_index(16);

    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& agent = agents_[i];
        if (agent.state == AgentState::COMPLETED ||
            agent.state == AgentState::QUEUED ||
            agent.state == AgentState::SERVICING ||
            agent.pathway_from >= 0 ||
            agent.destination_zone_id < 0 ||
            agent.current_zone_id == agent.destination_zone_id) {
            continue;
        }

        if (!force_recalc &&
            (elapsed_ticks_ - agent.last_reroute_tick) < route_cost_model_.reroute_cooldown_ticks) {
            continue;
        }

        // Check if current planned route actually faces a blocked or congested edge/zone.
        bool current_route_pressured = agent.planned_route.size() < 2 ||
                                       agent.route_cursor + 1 >= agent.planned_route.size();
        bool hard_blocked = false;
        if (!current_route_pressured) {
            const int next_id = agent.planned_route[agent.route_cursor + 1];
            dsa::EdgeInfo edge{};
            const ZoneState* next_zone = getZone(next_id);
            if (!graph_.findEdge(agent.current_zone_id, next_id, edge) ||
                edge.blocked ||
                (next_zone != nullptr && next_zone->hazardous)) {
                current_route_pressured = true;
                hard_blocked = true;
            } else {
                const double lr =
                    edge.capacity > 0
                        ? static_cast<double>(edge.load) / static_cast<double>(edge.capacity)
                        : 0.0;
                if (lr >= thresholds_.pathway_congested_ratio ||
                    (next_zone != nullptr && next_zone->occupancyRatio() >= thresholds_.high_ratio)) {
                    current_route_pressured = true;
                }
            }
        }

        if (!current_route_pressured && !force_recalc) {
            continue;
        }

        // Build remaining original subpath cleanly for comparison.
        dsa::DynamicArray<int> orig_subpath;
        for (std::size_t k = agent.route_cursor; k < agent.planned_route.size(); ++k) {
            orig_subpath.pushBack(agent.planned_route[k]);
        }
        const double orig_cost = computeRouteCost(orig_subpath, agent.priority);
        const double orig_dist = computeRouteDistance(orig_subpath);

        AdaptiveCostContext ctx{
            this,
            &zones_,
            &zone_index_,
            &route_cost_model_,
            agent.priority,
            agent.destination_zone_id,
            true,
        };
        const dsa::PathResult candidate = dsa::dijkstraWeighted(
            graph_, agent.current_zone_id, agent.destination_zone_id, evaluateAdaptiveEdgeCost, &ctx);
        if (!candidate.found || candidate.path.size() < 2) {
            continue;
        }
        if (routesEqual(orig_subpath, candidate.path)) {
            continue;
        }

        const bool improves_enough =
            hard_blocked ||
            !std::isfinite(orig_cost) ||
            candidate.total_cost < orig_cost * (1.0 - route_cost_model_.reroute_improvement_threshold);
        if (!improves_enough) {
            continue;
        }

        const double new_dist = computeRouteDistance(candidate.path);
        agent.planned_route = candidate.path;
        agent.route_cursor = 0;
        agent.last_reroute_tick = elapsed_ticks_;
        agent.stranded = false;
        if (emergency_state_.active) {
            ++emergency_state_.route_changes_count;
        }

        std::ostringstream key_ss;
        key_ss << agent.current_zone_id << "->" << agent.destination_zone_id << ":";
        for (std::size_t k = 0; k < candidate.path.size(); ++k) {
            key_ss << candidate.path[k] << ",";
        }
        const std::string bkey = key_ss.str();
        const std::size_t* existing_idx = batch_decision_index.search(bkey);
        if (existing_idx != nullptr) {
            ++routing_decisions_[*existing_idx].agent_count_affected;
            continue;
        }

        RoutingDecisionRecord rec;
        rec.decision_id = "RD-" + std::to_string(next_routing_seq_++);
        rec.tick = elapsed_ticks_;
        rec.simulation_time = simulation_time_;
        rec.trigger_reason = trigger_reason;
        rec.agent_count_affected = 1;
        rec.from_zone_id = agent.current_zone_id;
        rec.to_zone_id = agent.destination_zone_id;
        rec.original_route = orig_subpath;
        rec.new_route = candidate.path;
        rec.original_distance = std::isfinite(orig_dist) ? orig_dist : 0.0;
        rec.new_distance = new_dist;
        rec.distance_diff = new_dist - rec.original_distance;
        rec.original_cost = std::isfinite(orig_cost) ? orig_cost : candidate.total_cost;
        rec.new_cost = candidate.total_cost;
        rec.estimated_time_diff_s =
            (agent.desired_speed > 0.1) ? (rec.distance_diff / agent.desired_speed) : 0.0;
        const double relief =
            (std::isfinite(orig_cost) && orig_cost > 1e-6)
                ? std::max(0.0, ((orig_cost - candidate.total_cost) / orig_cost) * 100.0)
                : 15.0;
        rec.expected_congestion_relief_pct = std::min(100.0, relief);
        rec.expected_congestion_relief_note =
            "Simulated model estimate: switching avoids saturated corridor cost penalty.";
        rec.is_estimate = true;

        if (routing_decisions_.size() >= 60) {
            for (std::size_t s = 1; s < routing_decisions_.size(); ++s) {
                routing_decisions_[s - 1] = std::move(routing_decisions_[s]);
            }
            routing_decisions_[routing_decisions_.size() - 1] = std::move(rec);
            batch_decision_index.insert(bkey, routing_decisions_.size() - 1);
        } else {
            batch_decision_index.insert(bkey, routing_decisions_.size());
            routing_decisions_.pushBack(std::move(rec));
        }
    }
}

bool SimulationEngine::setPathwayBlocked(int from_zone,
                                         int to_zone,
                                         bool blocked,
                                         bool bidirectional,
                                         bool emergency_only,
                                         const std::string& source,
                                         std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (!graph_.hasVertex(from_zone) || !graph_.hasVertex(to_zone)) {
        error_message = "Invalid pathway zone ID";
        return false;
    }
    if (!graph_.hasEdge(from_zone, to_zone)) {
        error_message = "Pathway does not exist in venue topology";
        return false;
    }

    graph_.setEdgeBlocked(from_zone, to_zone, blocked, bidirectional);
    emergency_only_edges_.insert(encodeEdgeKey(from_zone, to_zone), emergency_only);
    if (bidirectional && graph_.hasEdge(to_zone, from_zone)) {
        emergency_only_edges_.insert(encodeEdgeKey(to_zone, from_zone), emergency_only);
    }

    int affected = 0;
    int rerouted = 0;
    int stranded_cnt = 0;

    for (std::size_t i = 0; i < agents_.size(); ++i) {
        Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            continue;
        }
        const bool on_edge =
            (a.pathway_from == from_zone && a.pathway_to == to_zone) ||
            (bidirectional && a.pathway_from == to_zone && a.pathway_to == from_zone);
        const bool depends_on_edge =
            on_edge || routeUsesEdge(a.planned_route, a.route_cursor, from_zone, to_zone);

        if (!depends_on_edge) {
            continue;
        }
        ++affected;

        if (blocked && on_edge) {
            dsa::EdgeInfo edge{};
            if (graph_.findEdge(a.pathway_from, a.pathway_to, edge)) {
                graph_.setEdgeLoad(edge.from, edge.to, std::max(0, edge.load - 1), false);
            }
            ZoneState* origin = getMutableZone(a.pathway_from);
            if (origin != nullptr) {
                ++origin->current_occupancy;
                ++origin->inflow_count_step;
            }
            a.current_zone_id = a.pathway_from;
            a.pathway_from = -1;
            a.pathway_to = -1;
            a.movement_progress = 0.0;
            a.state = (a.priority >= 10) ? AgentState::EVACUATING : AgentState::WAITING;
        }

        if (blocked && a.pathway_from < 0 && a.destination_zone_id >= 0) {
            const dsa::DynamicArray<int> prev_route = a.planned_route;
            const double prev_dist = computeRouteDistance(prev_route);
            if (planRouteForAgent(a, a.destination_zone_id, true)) {
                ++rerouted;
                const double new_dist = computeRouteDistance(a.planned_route);
                RoutingDecisionRecord dec;
                dec.decision_id = "RD-" + std::to_string(next_routing_seq_++);
                dec.tick = elapsed_ticks_;
                dec.simulation_time = simulation_time_;
                dec.trigger_reason = "BLOCKED_PATHWAY_" + std::to_string(from_zone) + "_" + std::to_string(to_zone);
                dec.agent_count_affected = 1;
                dec.from_zone_id = a.current_zone_id;
                dec.to_zone_id = a.destination_zone_id;
                dec.original_route = prev_route;
                dec.new_route = a.planned_route;
                dec.original_distance = prev_dist;
                dec.new_distance = new_dist;
                dec.distance_diff = new_dist - prev_dist;
                dec.estimated_time_diff_s =
                    (a.desired_speed > 0.1) ? (dec.distance_diff / a.desired_speed) : 0.0;
                dec.expected_congestion_relief_note =
                    "Rerouted around obstructed pathway " + std::to_string(from_zone) + "->" + std::to_string(to_zone);
                dec.is_estimate = true;
                routing_decisions_.pushBack(std::move(dec));
                if (emergency_state_.active) {
                    ++emergency_state_.route_changes_count;
                }
            } else {
                // Fall back to reachable open exit when original target is isolated.
                double ec = 0.0;
                const int fallback_exit = selectNearestReachableExit(a.current_zone_id, ec);
                if (fallback_exit >= 0 && planRouteForAgent(a, fallback_exit, true)) {
                    a.destination_zone_id = fallback_exit;
                    ++rerouted;
                } else {
                    a.stranded = true;
                    ++stranded_cnt;
                }
            }
        } else if (!blocked) {
            a.stranded = false;
        }
    }

    ObstructionEventRecord obs;
    obs.event_id = "OE-" + std::to_string(next_obstruction_seq_++);
    obs.tick = elapsed_ticks_;
    obs.simulation_time = simulation_time_;
    obs.from_zone_id = from_zone;
    obs.to_zone_id = to_zone;
    obs.action = blocked ? "BLOCKED" : (emergency_only ? "EMERGENCY_ONLY" : "UNBLOCKED");
    obs.source = source.empty() ? "MANUAL" : source;
    obs.affected_agents = affected;
    obs.rerouted_agents = rerouted;
    obs.stranded_agents = stranded_cnt;
    obstruction_events_.pushBack(std::move(obs));

    return true;
}

bool SimulationEngine::recalculateAdaptiveRoutes(const std::string& trigger_reason,
                                                 std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    updateAdaptiveRouting(
        trigger_reason.empty() ? "MANUAL_RECALCULATE" : trigger_reason, true);
    return true;
}

void SimulationEngine::refreshQueueRecommendations() {
    queue_recommendations_.clear();
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        if (!z.isServiceZone() || z.closed || z.hazardous) {
            continue;
        }
        const int qlen = z.currentQueueLength();
        const double q_ratio =
            z.queue_capacity > 0
                ? static_cast<double>(qlen) / static_cast<double>(z.queue_capacity)
                : 0.0;
        const double est_wait =
            (z.service_rate > 0.0 && qlen > 0) ? (static_cast<double>(qlen) / z.service_rate) * 60.0 : 0.0;

        if (q_ratio < 0.55 && est_wait < 20.0 && z.overflow_events == 0) {
            continue;
        }

        // Look for an alternate less congested compatible service point.
        int best_alt = -1;
        double best_alt_ratio = 1.0;
        std::string best_alt_name;
        for (std::size_t j = 0; j < zones_.size(); ++j) {
            const ZoneState& cand = zones_[j];
            if (cand.id == z.id || !cand.isServiceZone() || cand.closed || cand.hazardous ||
                cand.arrivals_restricted) {
                continue;
            }
            const bool compatible =
                (cand.zone_type == z.zone_type) ||
                (z.zone_type == SimZoneType::FOOD_STALL && cand.zone_type == SimZoneType::FOOD_STALL) ||
                (cand.queue_capacity > 0 && cand.service_rate >= z.service_rate * 0.6);
            if (!compatible) {
                continue;
            }
            const double cand_ratio =
                cand.queue_capacity > 0
                    ? static_cast<double>(cand.currentQueueLength()) / static_cast<double>(cand.queue_capacity)
                    : 0.0;
            if (cand_ratio < 0.50 && cand_ratio < best_alt_ratio) {
                const dsa::PathResult path = dsa::dijkstra(graph_, z.id, cand.id);
                if (path.found) {
                    best_alt = cand.id;
                    best_alt_ratio = cand_ratio;
                    best_alt_name = cand.name;
                }
            }
        }

        if (best_alt >= 0) {
            QueueRecommendation rec;
            rec.recommendation_id = "QR-REDIR-" + std::to_string(z.id) + "-" + std::to_string(best_alt);
            rec.zone_id = z.id;
            rec.zone_name = z.name;
            rec.action_type = "REDIRECT_TO_LESS_CONGESTED_POINT";
            rec.target_zone_id = best_alt;
            rec.target_zone_name = best_alt_name;
            rec.reason = z.name + " queue reached " + std::to_string(qlen) + "/" +
                         std::to_string(z.queue_capacity) + " (est. wait " +
                         std::to_string(static_cast<int>(est_wait)) + "s); " + best_alt_name +
                         " has spare queue capacity.";
            rec.estimated_wait_reduction_s = est_wait * 0.35;
            rec.actionable_in_engine = true;
            rec.requires_confirmation = true;
            rec.applied = applied_recommendations_.contains(rec.recommendation_id);
            queue_recommendations_.pushBack(std::move(rec));
        }

        if (q_ratio >= 0.80 || z.overflow_events > 0) {
            QueueRecommendation throttle;
            throttle.recommendation_id = "QR-THROTTLE-" + std::to_string(z.id);
            throttle.zone_id = z.id;
            throttle.zone_name = z.name;
            throttle.action_type = "RESTRICT_NEW_ARRIVALS";
            throttle.reason = z.name + " is approaching/exceeding queue capacity (" +
                              std::to_string(qlen) + "/" + std::to_string(z.queue_capacity) + ").";
            throttle.estimated_wait_reduction_s = est_wait * 0.20;
            throttle.actionable_in_engine = true;
            throttle.requires_confirmation = true;
            throttle.applied = z.arrivals_restricted;
            queue_recommendations_.pushBack(std::move(throttle));
        }

        // Advisory-only staffing notice (engine does not invent an extra counter without staffing change).
        QueueRecommendation advisory;
        advisory.recommendation_id = "QR-STAFF-" + std::to_string(z.id);
        advisory.zone_id = z.id;
        advisory.zone_name = z.name;
        advisory.action_type = "INCREASE_SERVICE_CAPACITY_ADVISORY";
        advisory.reason = "Advisory only: " + z.name + " queue wait is " +
                          std::to_string(static_cast<int>(est_wait)) +
                          "s at " + std::to_string(static_cast<int>(z.service_rate)) +
                          " /min service rate (requires physical counter staffing).";
        advisory.estimated_wait_reduction_s = -1.0;
        advisory.actionable_in_engine = false;
        advisory.requires_confirmation = false;
        advisory.applied = false;
        queue_recommendations_.pushBack(std::move(advisory));
    }
}

bool SimulationEngine::applyQueueRecommendation(const std::string& recommendation_id,
                                              std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    const QueueRecommendation* target = nullptr;
    for (std::size_t i = 0; i < queue_recommendations_.size(); ++i) {
        if (queue_recommendations_[i].recommendation_id == recommendation_id) {
            target = &queue_recommendations_[i];
            break;
        }
    }
    if (target == nullptr) {
        error_message = "Recommendation ID not found in active queue recommendations";
        return false;
    }
    if (!target->actionable_in_engine) {
        error_message = "Advisory recommendation requires physical operator intervention and is not simulated as an automatic counter";
        return false;
    }

    ZoneState* z = getMutableZone(target->zone_id);
    if (z == nullptr) {
        error_message = "Recommendation references missing zone";
        return false;
    }

    if (target->action_type == "REDIRECT_TO_LESS_CONGESTED_POINT") {
        if (getZone(target->target_zone_id) == nullptr) {
            error_message = "Target redistribution zone does not exist";
            return false;
        }
        z->arrivals_restricted = true;
        z->redirect_target_zone_id = target->target_zone_id;
        // Redirect active agents currently heading to congested zone (not already queued/servicing).
        for (std::size_t i = 0; i < agents_.size(); ++i) {
            Agent& a = agents_[i];
            if (a.state != AgentState::COMPLETED &&
                a.state != AgentState::QUEUED &&
                a.state != AgentState::SERVICING &&
                a.destination_zone_id == z->id) {
                a.destination_zone_id = target->target_zone_id;
                if (a.pathway_from < 0) {
                    planRouteForAgent(a, target->target_zone_id, true);
                }
            }
        }
    } else if (target->action_type == "RESTRICT_NEW_ARRIVALS") {
        z->arrivals_restricted = true;
    }

    applied_recommendations_.insert(recommendation_id, true);
    refreshQueueRecommendations();
    return true;
}

bool SimulationEngine::triggerEmergency(const std::string& emergency_type,
                                        int affected_zone_id,
                                        bool begin_immediately,
                                        std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (affected_zone_id >= 0 && !zone_index_.contains(affected_zone_id)) {
        error_message = "Invalid affected_zone_id for emergency";
        return false;
    }

    const bool valid_type =
        (emergency_type == "FIRE_HAZARD" ||
         emergency_type == "CROWD_SURGE" ||
         emergency_type == "CRITICAL_OVERCROWDING" ||
         emergency_type == "BLOCKED_PRIMARY_EXIT" ||
         emergency_type == "MULTIPLE_BLOCKED_PATHWAYS" ||
         emergency_type == "CUSTOM");
    if (!valid_type) {
        error_message = "Unsupported emergency_type";
        return false;
    }

    emergency_state_.triggered = true;
    emergency_state_.active = begin_immediately;
    emergency_state_.paused = (status_ == SimulationStatus::PAUSED);
    emergency_state_.emergency_type = emergency_type;
    emergency_state_.affected_zone_id = affected_zone_id;
    const ZoneState* az = getZone(affected_zone_id);
    emergency_state_.affected_zone_name = az != nullptr ? az->name : "Venue Wide";
    emergency_state_.trigger_time = simulation_time_;
    emergency_state_.trigger_tick = elapsed_ticks_;
    emergency_state_.hazardous_zone_ids.clear();
    emergency_state_.blocked_exit_ids.clear();

    if (emergency_type == "FIRE_HAZARD" && affected_zone_id >= 0) {
        ZoneState* hz = getMutableZone(affected_zone_id);
        if (hz != nullptr) {
            hz->hazardous = true;
            hz->closed = true;
            hz->updateStatus();
            emergency_state_.hazardous_zone_ids.pushBack(hz->id);
        }
    } else if (emergency_type == "BLOCKED_PRIMARY_EXIT") {
        int blocked_exit = -1;
        if (affected_zone_id >= 0) {
            ZoneState* ez = getMutableZone(affected_zone_id);
            if (ez != nullptr && ez->isExitZone()) {
                blocked_exit = ez->id;
            }
        }
        if (blocked_exit < 0 && !exit_ids_.empty()) {
            blocked_exit = exit_ids_[0];
        }
        if (blocked_exit >= 0) {
            ZoneState* ez = getMutableZone(blocked_exit);
            if (ez != nullptr) {
                ez->closed = true;
                ez->hazardous = true;
                ez->updateStatus();
                emergency_state_.blocked_exit_ids.pushBack(blocked_exit);
            }
        }
    } else if (emergency_type == "MULTIPLE_BLOCKED_PATHWAYS") {
        // Block first two distinct incident corridors on affected zone or first major activity zone.
        const int target = affected_zone_id >= 0
                               ? affected_zone_id
                               : (!activity_ids_.empty() ? activity_ids_[0] : -1);
        if (target >= 0 && graph_.hasVertex(target)) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(target);
            int blocked_count = 0;
            for (std::size_t i = 0; i < edges.size() && blocked_count < 2; ++i) {
                std::string dummy;
                setPathwayBlocked(edges[i].from, edges[i].to, true, true, false, "EMERGENCY", dummy);
                ++blocked_count;
            }
        }
    } else if (emergency_type == "CROWD_SURGE" || emergency_type == "CRITICAL_OVERCROWDING") {
        config_.arrival_rate = std::max(config_.arrival_rate * 2.0, 90.0);
    }

    if (begin_immediately) {
        return beginEvacuation(error_message);
    }
    updateZoneStatusesAndEvents();
    return true;
}

bool SimulationEngine::beginEvacuation(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    if (!emergency_state_.triggered) {
        emergency_state_.triggered = true;
        emergency_state_.emergency_type = "CUSTOM";
        emergency_state_.trigger_time = simulation_time_;
        emergency_state_.trigger_tick = elapsed_ticks_;
    }
    emergency_state_.active = true;
    emergency_state_.paused = false;
    config_.scenario = ScenarioType::EMERGENCY_EVACUATION;
    if (status_ == SimulationStatus::CREATED || status_ == SimulationStatus::PAUSED) {
        status_ = SimulationStatus::RUNNING;
    }
    // Lift emergency-only locks on egress edges so emergency exits are accessible.
    for (std::size_t i = 0; i < exit_ids_.size(); ++i) {
        const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(exit_ids_[i]);
        for (std::size_t j = 0; j < edges.size(); ++j) {
            emergency_only_edges_.insert(encodeEdgeKey(edges[j].to, edges[j].from), false);
            emergency_only_edges_.insert(encodeEdgeKey(edges[j].from, edges[j].to), false);
        }
    }

    triggerEmergencyEvacuation();
    updateZoneClearanceTracking();
    updateZoneStatusesAndEvents();
    return true;
}

bool SimulationEngine::resetEmergency(std::string& error_message) {
    if (!initialized_) {
        error_message = "Simulation is not initialized";
        return false;
    }
    config_.scenario = pre_emergency_scenario_;
    config_.arrival_rate = pre_emergency_arrival_rate_;
    return reset(error_message);
}

void SimulationEngine::updateZoneClearanceTracking() {
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        ZoneState& z = zones_[i];
        if (z.isExitZone()) {
            continue;
        }
        if (z.current_occupancy > 0) {
            z.had_nonempty_population = true;
            z.cleared_after_evac = false;
            z.clear_time_s = -1.0;
        } else if (z.had_nonempty_population && !z.cleared_after_evac) {
            z.cleared_after_evac = true;
            z.clear_time_s = simulation_time_;
        }
    }
}

dsa::DynamicArray<SpatialDensityCell> SimulationEngine::buildSpatialDensityGrid() const {
    dsa::DynamicArray<SpatialDensityCell> cells;
    if (zones_.empty()) {
        return cells;
    }

    double min_x = zones_[0].x;
    double max_x = zones_[0].x;
    double min_y = zones_[0].y;
    double max_y = zones_[0].y;
    for (std::size_t i = 1; i < zones_.size(); ++i) {
        min_x = std::min(min_x, zones_[i].x);
        max_x = std::max(max_x, zones_[i].x);
        min_y = std::min(min_y, zones_[i].y);
        max_y = std::max(max_y, zones_[i].y);
    }
    min_x -= 10.0;
    max_x += 10.0;
    min_y -= 10.0;
    max_y += 10.0;

    constexpr int kCols = 10;
    constexpr int kRows = 7;
    const double cell_w = std::max(1.0, (max_x - min_x) / static_cast<double>(kCols));
    const double cell_h = std::max(1.0, (max_y - min_y) / static_cast<double>(kRows));
    const double cell_area = cell_w * cell_h;

    const std::size_t total_cells = static_cast<std::size_t>(kCols * kRows);
    dsa::DynamicArray<int> counts(total_cells);
    dsa::DynamicArray<double> speed_sums(total_cells);
    for (std::size_t k = 0; k < total_cells; ++k) {
        counts.pushBack(0);
        speed_sums.pushBack(0.0);
    }

    // O(A) spatial binning directly from authoritative Phase 4 coordinates (zero O(A^2) scans).
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        const Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            continue;
        }
        double ax = 0.0;
        double ay = 0.0;
        if (a.pathway_from >= 0 && a.pathway_to >= 0) {
            const ZoneState* s = getZone(a.pathway_from);
            const ZoneState* d = getZone(a.pathway_to);
            if (s != nullptr && d != nullptr) {
                ax = s->x + (d->x - s->x) * std::clamp(a.movement_progress, 0.0, 1.0);
                ay = s->y + (d->y - s->y) * std::clamp(a.movement_progress, 0.0, 1.0);
            }
        } else {
            const ZoneState* cz = getZone(a.current_zone_id);
            if (cz != nullptr) {
                ax = cz->x;
                ay = cz->y;
            }
        }
        int col = static_cast<int>((ax - min_x) / cell_w);
        int row = static_cast<int>((ay - min_y) / cell_h);
        col = std::clamp(col, 0, kCols - 1);
        row = std::clamp(row, 0, kRows - 1);
        const std::size_t cidx = static_cast<std::size_t>(row * kCols + col);
        ++counts[cidx];
        speed_sums[cidx] += a.last_effective_speed;
    }

    for (int r = 0; r < kRows; ++r) {
        for (int c = 0; c < kCols; ++c) {
            const std::size_t cidx = static_cast<std::size_t>(r * kCols + c);
            if (counts[cidx] == 0) {
                continue;
            }
            SpatialDensityCell cell;
            cell.col = c;
            cell.row = r;
            cell.x = min_x + (static_cast<double>(c) + 0.5) * cell_w;
            cell.y = min_y + (static_cast<double>(r) + 0.5) * cell_h;
            cell.width_m = cell_w;
            cell.height_m = cell_h;
            cell.agent_count = counts[cidx];
            cell.avg_speed_mps = speed_sums[cidx] / static_cast<double>(counts[cidx]);
            cell.modeled_density_per_sqm = static_cast<double>(counts[cidx]) / cell_area;
            cell.intensity = std::min(1.0, static_cast<double>(counts[cidx]) / 18.0);
            if (cell.intensity >= 0.85) {
                cell.level = "CRITICAL";
            } else if (cell.intensity >= 0.55) {
                cell.level = "HIGH";
            } else if (cell.intensity >= 0.25) {
                cell.level = "ELEVATED";
            } else {
                cell.level = "NORMAL";
            }
            cells.pushBack(std::move(cell));
        }
    }
    return cells;
}

dsa::DynamicArray<ZoneAnalyticsSnapshot> SimulationEngine::buildZoneAnalytics() const {
    dsa::HashTable<int, double> speed_sum(zones_.size() * 2 + 8);
    dsa::HashTable<int, int> speed_cnt(zones_.size() * 2 + 8);
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        const Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            continue;
        }
        const int zid = (a.pathway_from >= 0) ? a.pathway_from : a.current_zone_id;
        const double* sp = speed_sum.search(zid);
        speed_sum.insert(zid, (sp != nullptr ? *sp : 0.0) + a.last_effective_speed);
        const int* cp = speed_cnt.search(zid);
        speed_cnt.insert(zid, (cp != nullptr ? *cp : 0) + 1);
    }

    dsa::DynamicArray<ZoneAnalyticsSnapshot> out(zones_.size());
    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        ZoneAnalyticsSnapshot za;
        za.zone_id = z.id;
        za.name = z.name;
        za.zone_type = simZoneTypeToString(z.zone_type);
        za.current_population = z.current_occupancy;
        za.max_capacity = z.max_capacity;
        const double occ_ratio = z.occupancyRatio();
        za.occupancy_pct = occ_ratio * 100.0;
        za.density_available = false;
        za.density_per_sqm = -1.0;

        const double* ssum = speed_sum.search(z.id);
        const int* scnt = speed_cnt.search(z.id);
        za.average_speed_mps = (ssum != nullptr && scnt != nullptr && *scnt > 0)
                                   ? (*ssum / static_cast<double>(*scnt))
                                   : 0.0;
        za.inflow_rate_per_min = z.inflow_rate_per_min;
        za.outflow_rate_per_min = z.outflow_rate_per_min;
        za.queue_length = z.currentQueueLength();
        za.queue_capacity = z.queue_capacity;
        za.estimated_wait_time_s =
            z.service_rate > 0.0
                ? (za.queue_length > 0
                       ? (static_cast<double>(za.queue_length) / z.service_rate) * 60.0
                       : z.averageWaitTime())
                : -1.0;
        za.queue_growth_rate_per_min = z.queue_growth_rate_per_min;
        za.queue_overflow_count = z.overflow_events;
        const double q_ratio =
            z.queue_capacity > 0
                ? static_cast<double>(za.queue_length) / static_cast<double>(z.queue_capacity)
                : 0.0;
        za.congestion_score = std::min(100.0, occ_ratio * 65.0 + q_ratio * 35.0);
        za.time_above_warning_s = z.time_above_warning_s;
        za.density_level = classifyDensityLevel(occ_ratio, z.closed, z.hazardous, thresholds_);
        za.hazardous = z.hazardous;
        za.arrivals_restricted = z.arrivals_restricted;

        bool interference = false;
        if (graph_.hasVertex(z.id)) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(z.id);
            for (std::size_t j = 0; j < edges.size(); ++j) {
                const double lr =
                    edges[j].capacity > 0
                        ? static_cast<double>(edges[j].load) / static_cast<double>(edges[j].capacity)
                        : 0.0;
                if (edges[j].blocked || lr >= thresholds_.pathway_congested_ratio) {
                    interference = true;
                    break;
                }
            }
        }
        za.nearby_pathway_interference = interference;
        out.pushBack(std::move(za));
    }
    return out;
}

IntelligenceSnapshot SimulationEngine::getIntelligenceSnapshot() const {
    IntelligenceSnapshot intel;
    intel.thresholds = thresholds_;
    intel.route_cost_model = route_cost_model_;
    intel.zone_analytics = buildZoneAnalytics();
    intel.density_grid = buildSpatialDensityGrid();
    intel.density_trends = density_trends_;
    intel.congestion_events = congestion_records_;
    intel.routing_decisions = routing_decisions_;
    intel.obstruction_events = obstruction_events_;
    intel.queue_recommendations = queue_recommendations_;
    intel.emergency = emergency_state_;

    intel.emergency.stranded_agents = 0;
    intel.emergency.stranded_agent_ids.clear();
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        if (agents_[i].state != AgentState::COMPLETED && agents_[i].stranded) {
            ++intel.emergency.stranded_agents;
            intel.emergency.stranded_agent_ids.pushBack(agents_[i].id);
        }
    }

    double peak_pct = -1.0;
    for (std::size_t i = 0; i < intel.zone_analytics.size(); ++i) {
        const ZoneAnalyticsSnapshot& za = intel.zone_analytics[i];
        if (za.occupancy_pct > peak_pct) {
            peak_pct = za.occupancy_pct;
            intel.highest_density_zone_id = za.zone_id;
            intel.highest_density_zone_name = za.name;
            intel.peak_zone_occupancy_pct = za.occupancy_pct;
        }
    }
    return intel;
}

EvacuationReport SimulationEngine::getEvacuationReport() const {
    EvacuationReport rep;
    rep.simulation_id = config_.simulation_id;
    rep.venue_template = venueTemplateToString(config_.venue_template);
    rep.emergency = emergency_state_;

    const int spawned = static_cast<int>(agents_.size());
    rep.total_agents = spawned;
    rep.evacuated_agents = completed_agents_count_;
    rep.agents_remaining = std::max(0, spawned - completed_agents_count_);

    dsa::HashTable<int, int> assigned_by_exit(exit_ids_.size() * 2 + 4);
    dsa::HashTable<int, int> completed_by_exit(exit_ids_.size() * 2 + 4);

    double evac_time_sum = 0.0;
    int evac_time_count = 0;
    double max_evac_time = 0.0;

    rep.stranded_agents = 0;
    rep.emergency.stranded_agent_ids.clear();
    for (std::size_t i = 0; i < agents_.size(); ++i) {
        const Agent& a = agents_[i];
        if (a.state == AgentState::COMPLETED) {
            if (a.evacuation_end_time >= 0.0 && a.evacuation_start_time >= 0.0) {
                const double elapsed = std::max(0.0, a.evacuation_end_time - a.evacuation_start_time);
                evac_time_sum += elapsed;
                max_evac_time = std::max(max_evac_time, elapsed);
                ++evac_time_count;
            }
            if (a.destination_zone_id >= 0) {
                const int* cp = completed_by_exit.search(a.destination_zone_id);
                completed_by_exit.insert(a.destination_zone_id, (cp != nullptr ? *cp : 0) + 1);
            }
        } else {
            if (a.stranded) {
                ++rep.stranded_agents;
                rep.emergency.stranded_agent_ids.pushBack(a.id);
            }
            if (a.destination_zone_id >= 0) {
                const int* ap = assigned_by_exit.search(a.destination_zone_id);
                assigned_by_exit.insert(a.destination_zone_id, (ap != nullptr ? *ap : 0) + 1);
            }
        }
    }
    rep.emergency.stranded_agents = rep.stranded_agents;
    rep.completion_pct =
        spawned > 0 ? (static_cast<double>(completed_agents_count_) / static_cast<double>(spawned)) * 100.0 : 0.0;
    rep.average_evacuation_time_s =
        evac_time_count > 0 ? (evac_time_sum / static_cast<double>(evac_time_count)) : -1.0;
    rep.max_evacuation_time_s = evac_time_count > 0 ? max_evac_time : -1.0;
    rep.route_changes_count =
        emergency_state_.route_changes_count > 0
            ? emergency_state_.route_changes_count
            : static_cast<int>(routing_decisions_.size());

    for (std::size_t i = 0; i < exit_ids_.size(); ++i) {
        const ZoneState* ez = getZone(exit_ids_[i]);
        if (ez == nullptr) {
            continue;
        }
        ExitAllocationSummary ex;
        ex.exit_id = ez->id;
        ex.exit_name = ez->name;
        ex.exit_type = simZoneTypeToString(ez->zone_type);
        ex.capacity = ez->max_capacity;
        ex.current_occupancy = ez->current_occupancy;
        const int* ap = assigned_by_exit.search(ez->id);
        const int* cp = completed_by_exit.search(ez->id);
        ex.assigned_agents = (ap != nullptr) ? *ap : 0;
        ex.evacuated_agents = (cp != nullptr) ? *cp : 0;
        ex.utilization_pct = ez->max_capacity > 0
                                 ? (static_cast<double>(ex.evacuated_agents + ex.assigned_agents) /
                                    static_cast<double>(ez->max_capacity)) *
                                       100.0
                                 : 0.0;
        ex.blocked = ez->closed || ez->hazardous;
        ex.reachable = !ex.blocked;
        rep.exit_distribution.pushBack(std::move(ex));
    }

    const dsa::DynamicArray<ZoneAnalyticsSnapshot> zanalytics = buildZoneAnalytics();
    for (std::size_t i = 0; i < zanalytics.size(); ++i) {
        if (zanalytics[i].density_level == "HIGH" ||
            zanalytics[i].density_level == "CRITICAL" ||
            zanalytics[i].congestion_score >= 50.0) {
            rep.congestion_hotspots.pushBack(zanalytics[i]);
        }
    }

    for (std::size_t i = 0; i < zones_.size(); ++i) {
        const ZoneState& z = zones_[i];
        if (!z.isExitZone()) {
            ZoneClearanceRecord clr;
            clr.zone_id = z.id;
            clr.zone_name = z.name;
            clr.remaining_agents = z.current_occupancy;
            clr.cleared = (z.current_occupancy == 0 && z.had_nonempty_population);
            clr.clear_time_s = clr.cleared ? z.clear_time_s : -1.0;
            rep.zone_clearance_times.pushBack(std::move(clr));
        }

        if (graph_.hasVertex(z.id)) {
            const dsa::DynamicArray<dsa::EdgeInfo> edges = graph_.getNeighbors(z.id);
            for (std::size_t j = 0; j < edges.size(); ++j) {
                if (edges[j].blocked) {
                    rep.blocked_pathways.pushBack(PathwayState::fromEdgeInfo(
                        edges[j], isEdgeEmergencyOnly(edges[j].from, edges[j].to), thresholds_.pathway_congested_ratio));
                }
            }
        }
    }

    return rep;
}

} // namespace crowdflow::sim
