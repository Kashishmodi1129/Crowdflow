#include "test_framework.hpp"

#include <iostream>

void registerAgentTests();
void registerVenueTemplateTests();
void registerSimulationTests();
void registerSimulationProtocolTests();

int main() {
    registerAgentTests();
    registerVenueTemplateTests();
    registerSimulationTests();
    registerSimulationProtocolTests();

    const auto& stats = crowdflow::test::globalStats();
    std::cout << "\nPhase 2 C++ Summary: " << stats.passed << " passed, " << stats.failed
              << " failed.\n";
    return stats.failed == 0 ? 0 : 1;
}
