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

    json pathways_arr = json::array();
    for (std::size_t i = 0; i < s.pathways.size(); ++i) {
        const PathwayState& p = s.pathways[i];
        pathways_arr.push_back(json{
            {"from", p.from},
            {"to", p.to},
            {"distance", p.distance},
            {"capacity", p.capacity},
            {"current_load", p.current_load},
            {"load_ratio", p.load_ratio},
            {"blocked", p.blocked},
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
        {"pathways", std::move(pathways_arr)},
        {"metrics", serializeMetrics(s.metrics)},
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
            command != "results") {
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

        return makeError(
                   command, request_id, "UNKNOWN_COMMAND", "Unsupported command: " + command)
            .dump();
    } catch (const std::exception& ex) {
        return makeError(command, request_id, "INTERNAL_ERROR", ex.what()).dump();
    }
}

} // namespace crowdflow::sim
