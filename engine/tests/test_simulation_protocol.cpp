#include "simulation/simulation_protocol.hpp"
#include "test_framework.hpp"

#include <nlohmann/json.hpp>

using namespace crowdflow::sim;
using json = nlohmann::json;

namespace {

void testProtocolLifecycleAndSnapshots() {
    SimulationProtocolHandler handler;
    bool should_exit = false;

    const std::string venues_resp =
        handler.handleLine(R"({"command":"venues","request_id":"v1"})", should_exit);
    CF_ASSERT_FALSE(should_exit);
    const json vj = json::parse(venues_resp);
    CF_ASSERT_TRUE(vj["ok"].get<bool>());
    CF_ASSERT_EQ(vj["data"]["venues"].size(), std::size_t{6});

    const std::string create_resp = handler.handleLine(
        R"({"command":"create","request_id":"c1","params":{"simulation_id":"sim-p2","venue_template":"COLLEGE_FEST","scenario":"NORMAL_CROWD","total_population":30,"arrival_rate":24.0,"duration_seconds":180.0,"random_seed":42}})",
        should_exit);
    const json cj = json::parse(create_resp);
    CF_ASSERT_TRUE(cj["ok"].get<bool>());
    CF_ASSERT_EQ(cj["data"]["schema_version"].get<std::string>(), std::string("2.0.0"));
    CF_ASSERT_EQ(cj["data"]["simulation_id"].get<std::string>(), std::string("sim-p2"));
    CF_ASSERT_EQ(cj["data"]["simulation_status"].get<std::string>(), std::string("CREATED"));

    const json start_j = json::parse(handler.handleLine(
        R"({"command":"start","simulation_id":"sim-p2"})", should_exit));
    CF_ASSERT_TRUE(start_j["ok"].get<bool>());
    CF_ASSERT_EQ(start_j["data"]["simulation_status"].get<std::string>(), std::string("RUNNING"));

    const json step_j = json::parse(handler.handleLine(
        R"({"command":"step","simulation_id":"sim-p2","params":{"ticks":15}})", should_exit));
    CF_ASSERT_TRUE(step_j["ok"].get<bool>());
    CF_ASSERT_EQ(step_j["data"]["elapsed_ticks"].get<int>(), 15);
    CF_ASSERT_TRUE(step_j["data"]["agents"].size() > 0);
    const json& first_agent = step_j["data"]["agents"][0];
    CF_ASSERT_TRUE(first_agent.contains("x") && first_agent["x"].is_number());
    CF_ASSERT_TRUE(first_agent.contains("y") && first_agent["y"].is_number());
    CF_ASSERT_TRUE(first_agent.contains("heading") && first_agent["heading"].is_number());

    const json results_j = json::parse(handler.handleLine(
        R"({"command":"results","simulation_id":"sim-p2"})", should_exit));
    CF_ASSERT_TRUE(results_j["ok"].get<bool>());
    CF_ASSERT_EQ(results_j["data"]["elapsed_ticks"].get<int>(), 15);

    const json shut_j = json::parse(handler.handleLine(
        R"({"command":"shutdown"})", should_exit));
    CF_ASSERT_TRUE(shut_j["ok"].get<bool>());
    CF_ASSERT_TRUE(should_exit);
}

void testProtocolMalformedAndErrorHandling() {
    SimulationProtocolHandler handler;
    bool should_exit = false;

    const json empty_j = json::parse(handler.handleLine("   ", should_exit));
    CF_ASSERT_FALSE(empty_j["ok"].get<bool>());
    CF_ASSERT_EQ(empty_j["error"]["code"].get<std::string>(), std::string("EMPTY_INPUT"));

    const json bad_json = json::parse(handler.handleLine("{bad json", should_exit));
    CF_ASSERT_FALSE(bad_json["ok"].get<bool>());
    CF_ASSERT_EQ(bad_json["error"]["code"].get<std::string>(), std::string("INVALID_JSON"));

    const json missing_cmd = json::parse(handler.handleLine(R"({"foo":1})", should_exit));
    CF_ASSERT_FALSE(missing_cmd["ok"].get<bool>());
    CF_ASSERT_EQ(missing_cmd["error"]["code"].get<std::string>(), std::string("MISSING_COMMAND"));

    const json unknown_cmd = json::parse(handler.handleLine(R"({"command":"fly"})", should_exit));
    CF_ASSERT_FALSE(unknown_cmd["ok"].get<bool>());
    CF_ASSERT_EQ(unknown_cmd["error"]["code"].get<std::string>(), std::string("UNKNOWN_COMMAND"));

    const json no_session = json::parse(handler.handleLine(R"({"command":"state"})", should_exit));
    CF_ASSERT_FALSE(no_session["ok"].get<bool>());
    CF_ASSERT_EQ(no_session["error"]["code"].get<std::string>(), std::string("SESSION_NOT_FOUND"));

    const json bad_cfg = json::parse(handler.handleLine(
        R"({"command":"create","params":{"venue_template":"MARS_BASE"}})", should_exit));
    CF_ASSERT_FALSE(bad_cfg["ok"].get<bool>());
    CF_ASSERT_EQ(bad_cfg["error"]["code"].get<std::string>(), std::string("INVALID_CONFIG"));
    CF_ASSERT_FALSE(should_exit);
}

void testProtocolPhase5IntelligenceCommands() {
    SimulationProtocolHandler handler;
    bool should_exit = false;

    const json create_resp = json::parse(handler.handleLine(
        R"({"command":"create","simulation_id":"p5-sim","params":{"venue_template":"COLLEGE_FEST","scenario":"NORMAL_CROWD","total_population":60,"arrival_rate":120}})",
        should_exit));
    CF_ASSERT_TRUE(create_resp["ok"].get<bool>());
    CF_ASSERT_TRUE(create_resp["data"].contains("intelligence"));

    CF_ASSERT_TRUE(json::parse(handler.handleLine(
        R"({"command":"start","simulation_id":"p5-sim"})", should_exit))["ok"].get<bool>());
    CF_ASSERT_TRUE(json::parse(handler.handleLine(
        R"({"command":"step","simulation_id":"p5-sim","params":{"ticks":12}})", should_exit))["ok"].get<bool>());

    const json block_resp = json::parse(handler.handleLine(
        R"({"command":"block_pathway","simulation_id":"p5-sim","params":{"from_zone":1,"to_zone":2,"blocked":true,"bidirectional":true}})",
        should_exit));
    CF_ASSERT_TRUE(block_resp["ok"].get<bool>());
    CF_ASSERT_TRUE(block_resp["data"]["intelligence"]["obstruction_events"].size() >= 1);

    const json recalc_resp = json::parse(handler.handleLine(
        R"({"command":"recalculate_routing","simulation_id":"p5-sim","params":{"reason":"TEST"}})",
        should_exit));
    CF_ASSERT_TRUE(recalc_resp["ok"].get<bool>());

    const json trig_resp = json::parse(handler.handleLine(
        R"({"command":"trigger_emergency","simulation_id":"p5-sim","params":{"emergency_type":"FIRE_HAZARD","affected_zone_id":3,"begin_immediately":true}})",
        should_exit));
    CF_ASSERT_TRUE(trig_resp["ok"].get<bool>());
    CF_ASSERT_TRUE(trig_resp["data"]["intelligence"]["emergency"]["active"].get<bool>());

    const json rep_resp = json::parse(handler.handleLine(
        R"({"command":"evacuation_report","simulation_id":"p5-sim"})", should_exit));
    CF_ASSERT_TRUE(rep_resp["ok"].get<bool>());
    CF_ASSERT_EQ(rep_resp["data"]["simulation_id"].get<std::string>(), std::string("p5-sim"));
    CF_ASSERT_TRUE(rep_resp["data"].contains("disclaimer"));
}

} // namespace

void registerSimulationProtocolTests() {
    crowdflow::test::runTest("SimulationProtocol: lifecycle and JSON snapshots",
                             testProtocolLifecycleAndSnapshots);
    crowdflow::test::runTest("SimulationProtocol: malformed input and error responses",
                             testProtocolMalformedAndErrorHandling);
    crowdflow::test::runTest("SimulationProtocol (Phase 5): intelligence & emergency commands",
                             testProtocolPhase5IntelligenceCommands);
}
