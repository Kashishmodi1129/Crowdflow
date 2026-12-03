#include "test_framework.hpp"

#include <iostream>

void registerGraphTests();
void registerCircularQueueTests();
void registerBinaryHeapTests();
void registerHashTableTests();
void registerGraphAlgorithmTests();

int main() {
    registerGraphTests();
    registerCircularQueueTests();
    registerBinaryHeapTests();
    registerHashTableTests();
    registerGraphAlgorithmTests();

    const auto& stats = crowdflow::test::globalStats();
    std::cout << "\nSummary: " << stats.passed << " passed, " << stats.failed << " failed.\n";
    return stats.failed == 0 ? 0 : 1;
}
