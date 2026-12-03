#include "simulation/simulation_protocol.hpp"

#include <iostream>
#include <string>

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    crowdflow::sim::SimulationProtocolHandler handler;
    std::string line;
    while (std::getline(std::cin, line)) {
        bool should_exit = false;
        const std::string response = handler.handleLine(line, should_exit);
        std::cout << response << '\n' << std::flush;
        if (should_exit) {
            break;
        }
    }
    return 0;
}
