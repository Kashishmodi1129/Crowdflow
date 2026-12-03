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

} // namespace

void registerSimulationProtocolTests() {
    crowdflow::test::runTest("SimulationProtocol: lifecycle and JSON snapshots",
                             testProtocolLifecycleAndSnapshots);
    crowdflow::test::runTest("SimulationProtocol: malformed input and error responses",
                             testProtocolMalformedAndErrorHandling);
}
