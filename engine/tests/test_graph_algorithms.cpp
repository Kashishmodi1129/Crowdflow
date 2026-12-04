#include "algorithms/graph_algorithms.hpp"
#include "test_framework.hpp"

#include <cmath>
#include <stdexcept>

using namespace crowdflow::dsa;

namespace {

Graph buildSampleVenueGraph() {
    Graph g;
    g.addVertex(1, "Main Entrance", ZoneType::Entrance, 500);
    g.addVertex(2, "Ticket Counter", ZoneType::TicketCounter, 200);
    g.addVertex(3, "Security Check", ZoneType::SecurityCheck, 250);
    g.addVertex(4, "Food Stall A", ZoneType::FoodStall, 100);
    g.addVertex(5, "Stage", ZoneType::Stage, 1200);
    g.addVertex(6, "Emergency Exit", ZoneType::EmergencyExit, 600);
    g.addVertex(7, "Isolated Medical Booth", ZoneType::MedicalBooth, 50);

    // Primary corridor: 1 -> 2 -> 3 -> 5 -> 6 (total = 10 + 10 + 15 + 20 = 55)
    // Bypass corridor:  1 -> 4 -> 5 -> 6      (total = 25 + 20 + 20 = 65)
    g.addUndirectedEdge(1, 2, 10.0, 150, 0, false);
    g.addUndirectedEdge(2, 3, 10.0, 150, 0, false);
    g.addUndirectedEdge(3, 5, 15.0, 180, 0, false);
    g.addUndirectedEdge(1, 4, 25.0, 120, 0, false);
    g.addUndirectedEdge(4, 5, 20.0, 120, 0, false);
    g.addUndirectedEdge(5, 6, 20.0, 300, 0, false);
    return g;
}

void testBfsAndDfsTraversals() {
    Graph g = buildSampleVenueGraph();

    const TraversalResult bfs_res = bfs(g, 1);
    CF_ASSERT_EQ(bfs_res.visit_order.size(), std::size_t{6});
    CF_ASSERT_EQ(bfs_res.visit_order[0], 1);
    CF_ASSERT_EQ(bfs_res.visit_order[1], 2);
    CF_ASSERT_EQ(bfs_res.visit_order[2], 4);
    CF_ASSERT_EQ(bfs_res.visit_order[3], 3);
    CF_ASSERT_EQ(bfs_res.visit_order[4], 5);
    CF_ASSERT_EQ(bfs_res.visit_order[5], 6);

    const TraversalResult dfs_res = dfs(g, 1);
    CF_ASSERT_EQ(dfs_res.visit_order.size(), std::size_t{6});
    CF_ASSERT_EQ(dfs_res.visit_order[0], 1);
    CF_ASSERT_EQ(dfs_res.visit_order[1], 2);
    CF_ASSERT_EQ(dfs_res.visit_order[2], 3);
    CF_ASSERT_EQ(dfs_res.visit_order[3], 5);
    CF_ASSERT_EQ(dfs_res.visit_order[4], 4);
    CF_ASSERT_EQ(dfs_res.visit_order[5], 6);

    // Block corridor 3 <-> 5 and 1 <-> 4; BFS should only reach 1, 2, 3.
    g.setEdgeBlocked(3, 5, true, true);
    g.setEdgeBlocked(1, 4, true, true);
    const TraversalResult blocked_bfs = bfs(g, 1, true);
    CF_ASSERT_EQ(blocked_bfs.visit_order.size(), std::size_t{3});

    // Ignoring blocked flags explores the full connected component (6 vertices).
    const TraversalResult physical_dfs = dfs(g, 1, false);
    CF_ASSERT_EQ(physical_dfs.visit_order.size(), std::size_t{6});

    CF_ASSERT_THROWS(bfs(g, 999), std::invalid_argument);
    CF_ASSERT_THROWS(dfs(g, 999), std::invalid_argument);
}

void testDijkstraShortestPathsAndBlocks() {
    Graph g = buildSampleVenueGraph();

    // Shortest path 1 -> 6 uses 1 -> 2 -> 3 -> 5 -> 6 (cost 55).
    const PathResult p1 = dijkstra(g, 1, 6);
    CF_ASSERT_TRUE(p1.found);
    CF_ASSERT_NEAR(p1.total_cost, 55.0, 1e-9);
    CF_ASSERT_EQ(p1.path.size(), std::size_t{5});
    CF_ASSERT_EQ(p1.path[0], 1);
    CF_ASSERT_EQ(p1.path[1], 2);
    CF_ASSERT_EQ(p1.path[2], 3);
    CF_ASSERT_EQ(p1.path[3], 5);
    CF_ASSERT_EQ(p1.path[4], 6);

    // Block 2 -> 3; Dijkstra must route around via 1 -> 4 -> 5 -> 6 (cost 65).
    g.setEdgeBlocked(2, 3, true, true);
    const PathResult p2 = dijkstra(g, 1, 6);
    CF_ASSERT_TRUE(p2.found);
    CF_ASSERT_NEAR(p2.total_cost, 65.0, 1e-9);
    CF_ASSERT_EQ(p2.path.size(), std::size_t{4});
    CF_ASSERT_EQ(p2.path[0], 1);
    CF_ASSERT_EQ(p2.path[1], 4);
    CF_ASSERT_EQ(p2.path[2], 5);
    CF_ASSERT_EQ(p2.path[3], 6);

    // Block 5 -> 6 so Emergency Exit becomes unreachable.
    g.setEdgeBlocked(5, 6, true, true);
    const PathResult p3 = dijkstra(g, 1, 6);
    CF_ASSERT_FALSE(p3.found);
    CF_ASSERT_TRUE(std::isinf(p3.total_cost));
    CF_ASSERT_TRUE(p3.path.empty());

    // Disconnected vertex 7 is unreachable from 1.
    const PathResult disconnected = dijkstra(g, 1, 7);
    CF_ASSERT_FALSE(disconnected.found);
    CF_ASSERT_TRUE(disconnected.path.empty());

    // Trivial source == target path.
    const PathResult same = dijkstra(g, 1, 1);
    CF_ASSERT_TRUE(same.found);
    CF_ASSERT_NEAR(same.total_cost, 0.0, 1e-9);
    CF_ASSERT_EQ(same.path.size(), std::size_t{1});
    CF_ASSERT_EQ(same.path[0], 1);

    CF_ASSERT_THROWS(dijkstra(g, 999, 6), std::invalid_argument);
    CF_ASSERT_THROWS(dijkstra(g, 1, 999), std::invalid_argument);
}

void testWeightedDijkstraDynamicCosts() {
    Graph g;
    for (int id = 1; id <= 4; ++id) {
        CF_ASSERT_TRUE(g.addVertex(id, "Z" + std::to_string(id), ZoneType::Generic, 100));
    }
    // Path A: 1 -> 2 -> 4 (distance 10 + 10 = 20, heavily congested load 90/100)
    CF_ASSERT_TRUE(g.addUndirectedEdge(1, 2, 10.0, 100, 90, false));
    CF_ASSERT_TRUE(g.addUndirectedEdge(2, 4, 10.0, 100, 90, false));
    // Path B: 1 -> 3 -> 4 (distance 18 + 18 = 36, empty load 0/100)
    CF_ASSERT_TRUE(g.addUndirectedEdge(1, 3, 18.0, 100, 0, false));
    CF_ASSERT_TRUE(g.addUndirectedEdge(3, 4, 18.0, 100, 0, false));

    // Unweighted Dijkstra picks 1 -> 2 -> 4 (distance 20).
    const PathResult base = dijkstra(g, 1, 4);
    CF_ASSERT_TRUE(base.found);
    CF_ASSERT_EQ(base.path[1], 2);

    // Weighted Dijkstra penalizes congested corridors and switches to 1 -> 3 -> 4.
    auto cost_fn = [](const EdgeInfo& e, void*, double& out_cost) -> bool {
        const double lr = e.capacity > 0 ? static_cast<double>(e.load) / e.capacity : 0.0;
        out_cost = e.distance + 80.0 * lr * lr;
        return true;
    };
    const PathResult adapted = dijkstraWeighted(g, 1, 4, cost_fn, nullptr);
    CF_ASSERT_TRUE(adapted.found);
    CF_ASSERT_EQ(adapted.path[1], 3);
    CF_ASSERT_NEAR(adapted.total_cost, 36.0, 1e-9);
}

} // namespace

void registerGraphAlgorithmTests() {
    crowdflow::test::runTest("GraphAlgorithms: BFS and DFS traversals", testBfsAndDfsTraversals);
    crowdflow::test::runTest("GraphAlgorithms: Dijkstra with blocked and disconnected paths",
                             testDijkstraShortestPathsAndBlocks);
    crowdflow::test::runTest("GraphAlgorithms: weighted Dijkstra selects less congested path",
                             testWeightedDijkstraDynamicCosts);
}
