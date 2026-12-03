#pragma once

#include "simulation/simulation_engine.hpp"

#include <string>

namespace crowdflow::sim {

/**
 * Stateful JSON Lines protocol processor for the long-running native C++ engine process.
 * Reads one JSON command per line and produces one JSON response line without emitting
 * diagnostics to stdout.
 */
class SimulationProtocolHandler {
public:
    SimulationProtocolHandler() = default;

    /**
     * Processes a single JSON command line and returns a serialized single-line JSON response.
     * Sets should_exit = true when handling the "shutdown" command.
     */
    [[nodiscard]] std::string handleLine(const std::string& line, bool& should_exit);

private:
    SimulationEngine engine_;
    std::string active_simulation_id_;
};

} // namespace crowdflow::sim
