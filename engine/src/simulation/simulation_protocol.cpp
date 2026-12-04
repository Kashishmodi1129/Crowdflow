#include "simulation/simulation_protocol.hpp"

#include "simulation/venue_template.hpp"

#include <nlohmann/json.hpp>

#include <exception>
#include <string>

namespace crowdflow::sim {

namespace {

using json = nlohmann::json;

json serializeMetrics(const SimulationMetrics& m) {
    return json{
        {"total_agents", m.total_agents},
        {"spawned_agents", m.spawned_agents},
        {"active_agents", m.active_agents},
        {"completed_agents", m.completed_agents},
        {"total_waiting", m.total_waiting},
        {"average_wait_time", m.average_wait_time},
        {"maximum_zone_occupancy_ratio", m.maximum_zone_occupancy_ratio},
        {"throughput", m.throughput},
        {"congestion_events", m.congestion_events},
    };
}

json serializeZones(const dsa::DynamicArray<ZoneSnapshot>& zones) {
    json arr = json::array();
    for (std::size_t i = 0; i < zones.size(); ++i) {
        const ZoneSnapshot& z = zones[i];
        arr.push_back(json{
            {"id", z.id},
            {"name", z.name},
            {"zone_type", z.zone_type},
            {"x", z.x},
            {"y", z.y},
            {"capacity", z.capacity},
            {"occupancy", z.occupancy},
            {"occupancy_ratio", z.occupancy_ratio},
            {"queue_length", z.queue_length},
            {"average_wait_time", z.average_wait_time},
            {"service_rate", z.service_rate},
            {"status", z.status},
        });
    }
    return arr;
}

json serializePathways(const dsa::DynamicArray<PathwayState>& pathways) {
    json pathways_arr = json::array();
    for (std::size_t i = 0; i < pathways.size(); ++i) {
        const PathwayState& p = pathways[i];
        pathways_arr.push_back(json{
            {"from", p.from},
            {"to", p.to},
            {"distance", p.distance},
            {"capacity", p.capacity},
            {"current_load", p.current_load},
            {"load_ratio", p.load_ratio},
            {"blocked", p.blocked},
            {"emergency_only", p.emergency_only},
            {"status", p.status},
        });
    }
    return pathways_arr;
}

json serializeZoneAnalyticsArray(const dsa::DynamicArray<ZoneAnalyticsSnapshot>& items) {
    json arr = json::array();
    for (std::size_t i = 0; i < items.size(); ++i) {
        const ZoneAnalyticsSnapshot& z = items[i];
        arr.push_back(json{
            {"zone_id", z.zone_id},
            {"name", z.name},
            {"zone_type", z.zone_type},
            {"current_population", z.current_population},
            {"max_capacity", z.max_capacity},
            {"occupancy_pct", z.occupancy_pct},
            {"density_available", z.density_available},
            {"density_per_sqm", z.density_available ? json(z.density_per_sqm) : json(nullptr)},
            {"average_speed_mps", z.average_speed_mps},
            {"inflow_rate_per_min", z.inflow_rate_per_min},
            {"outflow_rate_per_min", z.outflow_rate_per_min},
            {"queue_length", z.queue_length},
            {"queue_capacity", z.queue_capacity},
            {"estimated_wait_time_s", z.estimated_wait_time_s >= 0.0 ? json(z.estimated_wait_time_s) : json(nullptr)},
            {"queue_growth_rate_per_min", z.queue_growth_rate_per_min},
            {"queue_overflow_count", z.queue_overflow_count},
            {"congestion_score", z.congestion_score},
            {"time_above_warning_s", z.time_above_warning_s},
            {"density_level", z.density_level},
            {"hazardous", z.hazardous},
            {"arrivals_restricted", z.arrivals_restricted},
            {"nearby_pathway_interference", z.nearby_pathway_interference},
        });
    }
    return arr;
}

json serializeIntArray(const dsa::DynamicArray<int>& arr_in) {
    json arr = json::array();
    for (std::size_t i = 0; i < arr_in.size(); ++i) {
        arr.push_back(arr_in[i]);
    }
    return arr;
}

json serializeEmergency(const EmergencyStateSnapshot& e) {
    return json{
        {"triggered", e.triggered},
        {"active", e.active},
        {"paused", e.paused},
        {"emergency_type", e.emergency_type},
        {"affected_zone_id", e.affected_zone_id >= 0 ? json(e.affected_zone_id) : json(nullptr)},
        {"affected_zone_name", e.affected_zone_name},
        {"trigger_time", e.trigger_time},
        {"trigger_tick", e.trigger_tick},
        {"hazardous_zone_ids", serializeIntArray(e.hazardous_zone_ids)},
        {"blocked_exit_ids", serializeIntArray(e.blocked_exit_ids)},
        {"stranded_agents", e.stranded_agents},
        {"stranded_agent_ids", serializeIntArray(e.stranded_agent_ids)},
        {"route_changes_count", e.route_changes_count},
    };
}

json serializeIntelligence(const IntelligenceSnapshot& intel) {
    json grid_arr = json::array();
    for (std::size_t i = 0; i < intel.density_grid.size(); ++i) {
        const SpatialDensityCell& c = intel.density_grid[i];
        grid_arr.push_back(json{
            {"col", c.col},
            {"row", c.row},
            {"x", c.x},
            {"y", c.y},
            {"width_m", c.width_m},
            {"height_m", c.height_m},
            {"agent_count", c.agent_count},
            {"avg_speed_mps", c.avg_speed_mps},
            {"modeled_density_per_sqm", c.modeled_density_per_sqm},
            {"intensity", c.intensity},
            {"level", c.level},
        });
    }

    json trends_arr = json::array();
    for (std::size_t i = 0; i < intel.density_trends.size(); ++i) {
        const DensityTrendSample& t = intel.density_trends[i];
        trends_arr.push_back(json{
            {"tick", t.tick},
            {"simulation_time", t.simulation_time},
            {"peak_occupancy_pct", t.peak_occupancy_pct},
            {"mean_occupancy_pct", t.mean_occupancy_pct},
            {"active_agents", t.active_agents},
            {"total_waiting", t.total_waiting},
            {"highest_density_zone_id", t.highest_density_zone_id},
            {"highest_density_zone_name", t.highest_density_zone_name},
        });
    }

    json events_arr = json::array();
    for (std::size_t i = 0; i < intel.congestion_events.size(); ++i) {
        const CongestionEventRecord& ev = intel.congestion_events[i];
        events_arr.push_back(json{
            {"event_id", ev.event_id},
            {"venue_id", ev.venue_id},
            {"entity_type", ev.entity_type},
            {"entity_id", ev.entity_id},
            {"pathway_from", ev.pathway_from >= 0 ? json(ev.pathway_from) : json(nullptr)},
            {"pathway_to", ev.pathway_to >= 0 ? json(ev.pathway_to) : json(nullptr)},
            {"entity_name", ev.entity_name},
            {"severity", ev.severity},
            {"detection_time", ev.detection_time},
            {"detection_tick", ev.detection_tick},
            {"reason_code", ev.reason_code},
            {"reason_explanation", ev.reason_explanation},
            {"recommended_response", ev.recommended_response},
            {"resolution_status", ev.resolution_status},
            {"resolved_time", ev.resolved_time >= 0.0 ? json(ev.resolved_time) : json(nullptr)},
            {"occupancy_pct", ev.occupancy_pct},
            {"load_pct", ev.load_pct},
            {"queue_length", ev.queue_length},
            {"average_speed_mps", ev.average_speed_mps},
            {"inflow_rate", ev.inflow_rate},
            {"outflow_rate", ev.outflow_rate},
            {"congestion_score", ev.congestion_score},
        });
    }

    json routes_arr = json::array();
    for (std::size_t i = 0; i < intel.routing_decisions.size(); ++i) {
        const RoutingDecisionRecord& rd = intel.routing_decisions[i];
        routes_arr.push_back(json{
            {"decision_id", rd.decision_id},
            {"tick", rd.tick},
            {"simulation_time", rd.simulation_time},
            {"trigger_reason", rd.trigger_reason},
            {"agent_count_affected", rd.agent_count_affected},
            {"from_zone_id", rd.from_zone_id},
            {"to_zone_id", rd.to_zone_id},
            {"original_route", serializeIntArray(rd.original_route)},
            {"new_route", serializeIntArray(rd.new_route)},
            {"original_distance", rd.original_distance},
            {"new_distance", rd.new_distance},
            {"distance_diff", rd.distance_diff},
            {"original_cost", rd.original_cost},
            {"new_cost", rd.new_cost},
            {"estimated_time_diff_s", rd.estimated_time_diff_s},
            {"expected_congestion_relief_pct", rd.expected_congestion_relief_pct},
            {"expected_congestion_relief_note", rd.expected_congestion_relief_note},
            {"is_estimate", rd.is_estimate},
        });
    }

    json obs_arr = json::array();
    for (std::size_t i = 0; i < intel.obstruction_events.size(); ++i) {
        const ObstructionEventRecord& ob = intel.obstruction_events[i];
        obs_arr.push_back(json{
            {"event_id", ob.event_id},
            {"tick", ob.tick},
            {"simulation_time", ob.simulation_time},
            {"from_zone_id", ob.from_zone_id},
            {"to_zone_id", ob.to_zone_id},
            {"action", ob.action},
            {"source", ob.source},
            {"affected_agents", ob.affected_agents},
            {"rerouted_agents", ob.rerouted_agents},
            {"stranded_agents", ob.stranded_agents},
        });
    }

    json qrec_arr = json::array();
    for (std::size_t i = 0; i < intel.queue_recommendations.size(); ++i) {
        const QueueRecommendation& qr = intel.queue_recommendations[i];
        qrec_arr.push_back(json{
            {"recommendation_id", qr.recommendation_id},
            {"zone_id", qr.zone_id},
            {"zone_name", qr.zone_name},
            {"action_type", qr.action_type},
            {"target_zone_id", qr.target_zone_id >= 0 ? json(qr.target_zone_id) : json(nullptr)},
            {"target_zone_name", qr.target_zone_name},
            {"reason", qr.reason},
            {"estimated_wait_reduction_s",
             qr.estimated_wait_reduction_s >= 0.0 ? json(qr.estimated_wait_reduction_s) : json(nullptr)},
            {"actionable_in_engine", qr.actionable_in_engine},
            {"requires_confirmation", qr.requires_confirmation},
            {"applied", qr.applied},
        });
    }

    return json{
        {"thresholds",
         {{"elevated_ratio", intel.thresholds.elevated_ratio},
          {"high_ratio", intel.thresholds.high_ratio},
          {"critical_ratio", intel.thresholds.critical_ratio},
          {"pathway_congested_ratio", intel.thresholds.pathway_congested_ratio}}},
        {"route_cost_model",
         {{"distance_weight", intel.route_cost_model.distance_weight},
          {"congestion_weight", intel.route_cost_model.congestion_weight},
          {"capacity_weight", intel.route_cost_model.capacity_weight},
          {"zone_occupancy_weight", intel.route_cost_model.zone_occupancy_weight},
          {"safety_penalty", intel.route_cost_model.safety_penalty},
          {"reroute_improvement_threshold", intel.route_cost_model.reroute_improvement_threshold},
          {"reroute_cooldown_ticks", intel.route_cost_model.reroute_cooldown_ticks}}},
        {"highest_density_zone_id",
         intel.highest_density_zone_id >= 0 ? json(intel.highest_density_zone_id) : json(nullptr)},
        {"highest_density_zone_name", intel.highest_density_zone_name},
        {"peak_zone_occupancy_pct", intel.peak_zone_occupancy_pct},
        {"zone_analytics", serializeZoneAnalyticsArray(intel.zone_analytics)},
        {"density_grid", std::move(grid_arr)},
        {"density_trends", std::move(trends_arr)},
        {"congestion_events", std::move(events_arr)},
        {"routing_decisions", std::move(routes_arr)},
        {"obstruction_events", std::move(obs_arr)},
        {"queue_recommendations", std::move(qrec_arr)},
        {"emergency", serializeEmergency(intel.emergency)},
    };
}

json serializeEvacuationReport(const EvacuationReport& rep) {
    json exits_arr = json::array();
    for (std::size_t i = 0; i < rep.exit_distribution.size(); ++i) {
        const ExitAllocationSummary& ex = rep.exit_distribution[i];
        exits_arr.push_back(json{
            {"exit_id", ex.exit_id},
            {"exit_name", ex.exit_name},
            {"exit_type", ex.exit_type},
            {"capacity", ex.capacity},
            {"current_occupancy", ex.current_occupancy},
            {"utilization_pct", ex.utilization_pct},
            {"assigned_agents", ex.assigned_agents},
            {"evacuated_agents", ex.evacuated_agents},
            {"reachable", ex.reachable},
            {"blocked", ex.blocked},
        });
    }

    json clr_arr = json::array();
    for (std::size_t i = 0; i < rep.zone_clearance_times.size(); ++i) {
        const ZoneClearanceRecord& c = rep.zone_clearance_times[i];
        clr_arr.push_back(json{
            {"zone_id", c.zone_id},
            {"zone_name", c.zone_name},
            {"remaining_agents", c.remaining_agents},
            {"cleared", c.cleared},
            {"clear_time_s", c.clear_time_s >= 0.0 ? json(c.clear_time_s) : json(nullptr)},
        });
    }

    return json{
        {"simulation_id", rep.simulation_id},
        {"venue_template", rep.venue_template},
        {"emergency", serializeEmergency(rep.emergency)},
        {"total_agents", rep.total_agents},
        {"evacuated_agents", rep.evacuated_agents},
        {"agents_remaining", rep.agents_remaining},
        {"stranded_agents", rep.stranded_agents},
        {"completion_pct", rep.completion_pct},
        {"average_evacuation_time_s",
         rep.average_evacuation_time_s >= 0.0 ? json(rep.average_evacuation_time_s) : json(nullptr)},
        {"max_evacuation_time_s",
         rep.max_evacuation_time_s >= 0.0 ? json(rep.max_evacuation_time_s) : json(nullptr)},
        {"exit_distribution", std::move(exits_arr)},
        {"congestion_hotspots", serializeZoneAnalyticsArray(rep.congestion_hotspots)},
        {"blocked_pathways", serializePathways(rep.blocked_pathways)},
        {"route_changes_count", rep.route_changes_count},
        {"zone_clearance_times", std::move(clr_arr)},
        {"disclaimer", rep.disclaimer},
        {"assumptions", rep.assumptions},
    };
}

json serializeSnapshot(const SimulationStateSnapshot& s) {
    json agents_arr = json::array();
    for (std::size_t i = 0; i < s.agents.size(); ++i) {
        const AgentSnapshot& a = s.agents[i];
        agents_arr.push_back(json{
            {"id", a.id},
            {"current_zone_id", a.current_zone_id},
            {"destination_zone_id", a.destination_zone_id},
            {"agent_state", a.agent_state},
            {"pathway_from", a.pathway_from},
            {"pathway_to", a.pathway_to},
            {"movement_progress", a.movement_progress},
            {"priority", a.priority},
            {"x", a.x},
            {"y", a.y},
            {"heading", a.heading},
        });
    }

    return json{
        {"schema_version", s.schema_version},
        {"simulation_id", s.simulation_id},
        {"simulation_status", s.simulation_status},
        {"simulation_time", s.simulation_time},
        {"elapsed_ticks", s.elapsed_ticks},
        {"venue_template", s.venue_template},
        {"scenario", s.scenario},
        {"random_seed", s.random_seed},
        {"agents", std::move(agents_arr)},
        {"zones", serializeZones(s.zones)},
        {"pathways", serializePathways(s.pathways)},
        {"metrics", serializeMetrics(s.metrics)},
        {"intelligence", serializeIntelligence(s.intelligence)},
    };
}

json serializeResults(const SimulationResults& r) {
    return json{
        {"schema_version", r.schema_version},
        {"simulation_id", r.simulation_id},
        {"simulation_status", r.simulation_status},
        {"venue_template", r.venue_template},
        {"scenario", r.scenario},
        {"random_seed", r.random_seed},
        {"simulation_time", r.simulation_time},
        {"elapsed_ticks", r.elapsed_ticks},
        {"completed", r.completed},
        {"metrics", serializeMetrics(r.metrics)},
        {"zones", serializeZones(r.zones)},
        {"intelligence", serializeIntelligence(r.intelligence)},
    };
}

json serializeVenueSummary(const VenueTemplateSummary& v) {
    return json{
        {"id", v.id},
        {"name", v.name},
        {"description", v.description},
        {"zone_count", v.zone_count},
        {"pathway_count", v.pathway_count},
        {"default_population", v.default_population},
        {"default_arrival_rate", v.default_arrival_rate},
        {"default_duration_seconds", v.default_duration_seconds},
        {"default_blocked_from", v.default_blocked_from},
        {"default_blocked_to", v.default_blocked_to},
        {"default_selected_zone_id", v.default_selected_zone_id},
    };
}

json makeError(const std::string& command,
               const json& request_id,
               const std::string& code,
               const std::string& message) {
    json err = {
        {"ok", false},
        {"command", command},
        {"error", {{"code", code}, {"message", message}}},
    };
    if (!request_id.is_null()) {
        err["request_id"] = request_id;
    }
    return err;
}

json makeSuccess(const std::string& command, const json& request_id, json data) {
    json resp = {
        {"ok", true},
        {"command", command},
        {"data", std::move(data)},
    };
    if (!request_id.is_null()) {
        resp["request_id"] = request_id;
    }
    return resp;
}

bool validateSessionId(const SimulationEngine& engine,
                       const std::string& active_id,
                       const json& req,
                       const json& params,
                       const std::string& command,
                       const json& request_id,
                       json& out_error) {
    if (!engine.isInitialized()) {
        out_error = makeError(
            command, request_id, "SESSION_NOT_FOUND", "No active simulation session in process");
        return false;
    }
    std::string req_sim_id;
    if (req.contains("simulation_id") && req["simulation_id"].is_string()) {
        req_sim_id = req["simulation_id"].get<std::string>();
    } else if (params.contains("simulation_id") && params["simulation_id"].is_string()) {
        req_sim_id = params["simulation_id"].get<std::string>();
    }
    if (!req_sim_id.empty() && req_sim_id != active_id) {
        out_error = makeError(
            command,
            request_id,
            "SESSION_MISMATCH",
            "Requested simulation_id does not match this session process");
        return false;
    }
    return true;
}

} // namespace

std::string SimulationProtocolHandler::handleLine(const std::string& line, bool& should_exit) {
    should_exit = false;
    if (line.find_first_not_of(" \t\r\n") == std::string::npos) {
        return makeError("", nullptr, "EMPTY_INPUT", "Empty JSON command line").dump();
    }

    json req;
    try {
        req = json::parse(line);
    } catch (const std::exception& ex) {
        return makeError("", nullptr, "INVALID_JSON", std::string("Malformed JSON: ") + ex.what())
            .dump();
    }

    if (!req.is_object()) {
        return makeError("", nullptr, "INVALID_JSON", "Command payload must be a JSON object")
            .dump();
    }

    const json request_id = req.contains("request_id") ? req["request_id"] : json(nullptr);

    if (!req.contains("command") || !req["command"].is_string()) {
        return makeError("", request_id, "MISSING_COMMAND", "Missing string field 'command'")
            .dump();
    }
    const std::string command = req["command"].get<std::string>();
    const json params = (req.contains("params") && req["params"].is_object()) ? req["params"] : req;

    try {
        if (command == "venues") {
            const dsa::DynamicArray<VenueTemplateSummary> list = listVenueTemplates();
            json arr = json::array();
            for (std::size_t i = 0; i < list.size(); ++i) {
                arr.push_back(serializeVenueSummary(list[i]));
            }
            return makeSuccess(command, request_id, json{{"venues", std::move(arr)}}).dump();
        }

        if (command == "venue") {
            if (!params.contains("venue_template") || !params["venue_template"].is_string()) {
                return makeError(command,
                                 request_id,
                                 "INVALID_CONFIG",
                                 "Missing string field 'venue_template'")
                    .dump();
            }
            VenueTemplateType vtype = VenueTemplateType::COLLEGE_FEST;
            if (!parseVenueTemplate(params["venue_template"].get<std::string>(), vtype)) {
                return makeError(
                           command, request_id, "INVALID_CONFIG", "Unknown venue_template")
                    .dump();
            }
            const VenueTopology topo = buildVenueTemplate(vtype);
            const VenueTemplateValidationResult val = validateVenueTopology(topo);

            json zones_arr = json::array();
            json pathways_arr = json::array();
            for (std::size_t i = 0; i < topo.zones.size(); ++i) {
                const ZoneState& z = topo.zones[i];
                zones_arr.push_back(json{
                    {"id", z.id},
                    {"name", z.name},
                    {"zone_type", simZoneTypeToString(z.zone_type)},
                    {"x", z.x},
                    {"y", z.y},
                    {"capacity", z.max_capacity},
                    {"queue_capacity", z.queue_capacity},
                    {"service_rate", z.service_rate},
                });
                const dsa::DynamicArray<dsa::EdgeInfo> edges = topo.graph.getNeighbors(z.id);
                for (std::size_t j = 0; j < edges.size(); ++j) {
                    const PathwayState p = PathwayState::fromEdgeInfo(edges[j]);
                    pathways_arr.push_back(json{
                        {"from", p.from},
                        {"to", p.to},
                        {"distance", p.distance},
                        {"capacity", p.capacity},
                        {"blocked", p.blocked},
                    });
                }
            }

            return makeSuccess(
                       command,
                       request_id,
                       json{
                           {"summary", serializeVenueSummary(topo.summary)},
                           {"valid", val.valid},
                           {"zones", std::move(zones_arr)},
                           {"pathways", std::move(pathways_arr)},
                       })
                .dump();
        }

        if (command == "create") {
            SimulationConfig cfg;
            if (params.contains("simulation_id")) {
                if (!params["simulation_id"].is_string() ||
                    params["simulation_id"].get<std::string>().empty()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "simulation_id must be a non-empty string")
                        .dump();
                }
                cfg.simulation_id = params["simulation_id"].get<std::string>();
            } else if (req.contains("simulation_id") && req["simulation_id"].is_string() &&
                       !req["simulation_id"].get<std::string>().empty()) {
                cfg.simulation_id = req["simulation_id"].get<std::string>();
            }
            if (params.contains("venue_template")) {
                if (!params["venue_template"].is_string() ||
                    !parseVenueTemplate(params["venue_template"].get<std::string>(),
                                        cfg.venue_template)) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "Invalid venue_template")
                        .dump();
                }
            }
            if (params.contains("scenario")) {
                if (!params["scenario"].is_string() ||
                    !parseScenarioType(params["scenario"].get<std::string>(), cfg.scenario)) {
                    return makeError(
                               command, request_id, "INVALID_CONFIG", "Invalid scenario")
                        .dump();
                }
            }
            if (params.contains("total_population")) {
                if (!params["total_population"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "total_population must be an integer")
                        .dump();
                }
                cfg.total_population = params["total_population"].get<int>();
            }
            if (params.contains("arrival_rate")) {
                if (!params["arrival_rate"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "arrival_rate must be numeric")
                        .dump();
                }
                cfg.arrival_rate = params["arrival_rate"].get<double>();
            }
            if (params.contains("service_rate")) {
                if (!params["service_rate"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "service_rate must be numeric")
                        .dump();
                }
                cfg.service_rate = params["service_rate"].get<double>();
            }
            if (params.contains("duration_seconds")) {
                if (!params["duration_seconds"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "duration_seconds must be numeric")
                        .dump();
                }
                cfg.duration_seconds = params["duration_seconds"].get<double>();
            }
            if (params.contains("tick_interval_seconds")) {
                if (!params["tick_interval_seconds"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "tick_interval_seconds must be numeric")
                        .dump();
                }
                cfg.tick_interval_seconds = params["tick_interval_seconds"].get<double>();
            }
            if (params.contains("random_seed")) {
                if (!params["random_seed"].is_number_unsigned() &&
                    !(params["random_seed"].is_number_integer() &&
                      params["random_seed"].get<long long>() >= 0)) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "random_seed must be a non-negative integer")
                        .dump();
                }
                cfg.random_seed = params["random_seed"].get<std::uint64_t>();
            }
            if (params.contains("selected_zone_id") && !params["selected_zone_id"].is_null()) {
                if (!params["selected_zone_id"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "selected_zone_id must be an integer")
                        .dump();
                }
                cfg.selected_zone_id = params["selected_zone_id"].get<int>();
            }
            if (params.contains("blocked_pathway_from") &&
                !params["blocked_pathway_from"].is_null()) {
                if (!params["blocked_pathway_from"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "blocked_pathway_from must be an integer")
                        .dump();
                }
                cfg.blocked_pathway_from = params["blocked_pathway_from"].get<int>();
            }
            if (params.contains("blocked_pathway_to") &&
                !params["blocked_pathway_to"].is_null()) {
                if (!params["blocked_pathway_to"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "blocked_pathway_to must be an integer")
                        .dump();
                }
                cfg.blocked_pathway_to = params["blocked_pathway_to"].get<int>();
            }
            if (params.contains("surge_multiplier")) {
                if (!params["surge_multiplier"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "surge_multiplier must be numeric")
                        .dump();
                }
                cfg.surge_multiplier = params["surge_multiplier"].get<double>();
            }
            if (params.contains("surge_start_time")) {
                if (!params["surge_start_time"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "surge_start_time must be numeric")
                        .dump();
                }
                cfg.surge_start_time = params["surge_start_time"].get<double>();
            }
            if (params.contains("surge_end_time")) {
                if (!params["surge_end_time"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "surge_end_time must be numeric")
                        .dump();
                }
                cfg.surge_end_time = params["surge_end_time"].get<double>();
            }
            if (params.contains("simulation_speed")) {
                if (!params["simulation_speed"].is_number()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "simulation_speed must be numeric")
                        .dump();
                }
                cfg.simulation_speed = params["simulation_speed"].get<double>();
            }

            std::string err;
            if (!engine_.create(cfg, err)) {
                return makeError(command, request_id, "INVALID_CONFIG", err).dump();
            }
            active_simulation_id_ = engine_.config().simulation_id;
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "shutdown") {
            engine_.destroy();
            active_simulation_id_.clear();
            should_exit = true;
            return makeSuccess(command, request_id, json{{"status", "SHUTDOWN"}}).dump();
        }

        if (command != "start" && command != "pause" && command != "resume" &&
            command != "step" && command != "reset" && command != "state" &&
            command != "results" && command != "intelligence" &&
            command != "block_pathway" && command != "recalculate_routing" &&
            command != "apply_queue_recommendation" && command != "trigger_emergency" &&
            command != "begin_evacuation" && command != "reset_emergency" &&
            command != "evacuation_report" && command != "configure_intelligence") {
            return makeError(
                       command, request_id, "UNKNOWN_COMMAND", "Unsupported command: " + command)
                .dump();
        }

        json session_err;
        if (!validateSessionId(
                engine_, active_simulation_id_, req, params, command, request_id, session_err)) {
            return session_err.dump();
        }

        std::string err;
        if (command == "start") {
            if (!engine_.start(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "pause") {
            if (!engine_.pause(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "resume") {
            if (!engine_.resume(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "step") {
            int ticks = 1;
            if (params.contains("ticks")) {
                if (!params["ticks"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "ticks must be an integer")
                        .dump();
                }
                ticks = params["ticks"].get<int>();
            }
            if (!engine_.step(ticks, err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "reset") {
            if (!engine_.reset(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "state") {
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "results") {
            return makeSuccess(command, request_id, serializeResults(engine_.getFinalResults()))
                .dump();
        }

        if (command == "intelligence") {
            return makeSuccess(command, request_id, serializeIntelligence(engine_.getIntelligenceSnapshot()))
                .dump();
        }

        if (command == "evacuation_report") {
            return makeSuccess(command, request_id, serializeEvacuationReport(engine_.getEvacuationReport()))
                .dump();
        }

        if (command == "block_pathway") {
            if (!params.contains("from_zone") || !params["from_zone"].is_number_integer() ||
                !params.contains("to_zone") || !params["to_zone"].is_number_integer()) {
                return makeError(command,
                                 request_id,
                                 "INVALID_CONFIG",
                                 "from_zone and to_zone integers are required")
                    .dump();
            }
            const int from_zone = params["from_zone"].get<int>();
            const int to_zone = params["to_zone"].get<int>();
            const bool blocked = params.value("blocked", true);
            const bool bidirectional = params.value("bidirectional", true);
            const bool emergency_only = params.value("emergency_only", false);
            const std::string source = params.value("source", std::string("MANUAL"));
            if (!engine_.setPathwayBlocked(
                    from_zone, to_zone, blocked, bidirectional, emergency_only, source, err)) {
                return makeError(command, request_id, "INVALID_CONFIG", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "recalculate_routing") {
            const std::string reason = params.value("reason", std::string("MANUAL_RECALCULATE"));
            if (!engine_.recalculateAdaptiveRoutes(reason, err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "apply_queue_recommendation") {
            if (!params.contains("recommendation_id") ||
                !params["recommendation_id"].is_string()) {
                return makeError(command,
                                 request_id,
                                 "INVALID_CONFIG",
                                 "recommendation_id string is required")
                    .dump();
            }
            const std::string rec_id = params["recommendation_id"].get<std::string>();
            if (!engine_.applyQueueRecommendation(rec_id, err)) {
                return makeError(command, request_id, "INVALID_CONFIG", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "trigger_emergency") {
            const std::string etype = params.value("emergency_type", std::string("CUSTOM"));
            int az = -1;
            if (params.contains("affected_zone_id") && !params["affected_zone_id"].is_null()) {
                if (!params["affected_zone_id"].is_number_integer()) {
                    return makeError(command,
                                     request_id,
                                     "INVALID_CONFIG",
                                     "affected_zone_id must be an integer or null")
                        .dump();
                }
                az = params["affected_zone_id"].get<int>();
            }
            const bool begin_now = params.value("begin_immediately", false);
            if (!engine_.triggerEmergency(etype, az, begin_now, err)) {
                return makeError(command, request_id, "INVALID_CONFIG", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "begin_evacuation") {
            if (!engine_.beginEvacuation(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "reset_emergency") {
            if (!engine_.resetEmergency(err)) {
                return makeError(command, request_id, "INVALID_STATE", err).dump();
            }
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        if (command == "configure_intelligence") {
            DensityThresholds th = engine_.getIntelligenceSnapshot().thresholds;
            if (params.contains("elevated_ratio") && params["elevated_ratio"].is_number()) {
                th.elevated_ratio = params["elevated_ratio"].get<double>();
            }
            if (params.contains("high_ratio") && params["high_ratio"].is_number()) {
                th.high_ratio = params["high_ratio"].get<double>();
            }
            if (params.contains("critical_ratio") && params["critical_ratio"].is_number()) {
                th.critical_ratio = params["critical_ratio"].get<double>();
            }
            if (params.contains("pathway_congested_ratio") &&
                params["pathway_congested_ratio"].is_number()) {
                th.pathway_congested_ratio = params["pathway_congested_ratio"].get<double>();
            }
            if (th.elevated_ratio <= 0.0 || th.high_ratio <= th.elevated_ratio ||
                th.critical_ratio < th.high_ratio) {
                return makeError(command,
                                 request_id,
                                 "INVALID_CONFIG",
                                 "Thresholds must satisfy 0 < elevated_ratio < high_ratio <= critical_ratio")
                    .dump();
            }
            engine_.setDensityThresholds(th);
            return makeSuccess(command, request_id, serializeSnapshot(engine_.getStateSnapshot()))
                .dump();
        }

        return makeError(
                   command, request_id, "UNKNOWN_COMMAND", "Unsupported command: " + command)
            .dump();
    } catch (const std::exception& ex) {
        return makeError(command, request_id, "INTERNAL_ERROR", ex.what()).dump();
    }
}

} // namespace crowdflow::sim
