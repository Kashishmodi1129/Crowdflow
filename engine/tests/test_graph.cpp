#include "graph/graph.hpp"
#include "test_framework.hpp"

#include <stdexcept>

using namespace crowdflow::dsa;

namespace {

void testEmptySingleAndDisconnectedGraphs() {
    Graph empty_graph;
    CF_ASSERT_TRUE(empty_graph.empty());
    CF_ASSERT_EQ(empty_graph.vertexCount(), std::size_t{0});
    CF_ASSERT_EQ(empty_graph.directedEdgeCount(), std::size_t{0});
    CF_ASSERT_FALSE(empty_graph.hasVertex(0));
    CF_ASSERT_TRUE(empty_graph.findVertex(0) == nullptr);

    Graph single;
    CF_ASSERT_TRUE(single.addVertex(10, "Main Entrance", ZoneType::Entrance, 500));
    CF_ASSERT_FALSE(single.empty());
    CF_ASSERT_EQ(single.vertexCount(), std::size_t{1});
    CF_ASSERT_EQ(single.getVertex(10).name, std::string("Main Entrance"));
    CF_ASSERT_EQ(single.getNeighbors(10).size(), std::size_t{0});

    Graph disconnected;
    CF_ASSERT_TRUE(disconnected.addVertex(1, "Food Stall A", ZoneType::FoodStall, 80));
    CF_ASSERT_TRUE(disconnected.addVertex(2, "Ticket Counter", ZoneType::TicketCounter, 120));
    CF_ASSERT_TRUE(disconnected.addVertex(3, "Stage", ZoneType::Stage, 1000));
    CF_ASSERT_TRUE(disconnected.addVertex(4, "Medical Booth", ZoneType::MedicalBooth, 30));
    CF_ASSERT_TRUE(disconnected.addUndirectedEdge(1, 2, 25.0, 60, 10, false));
    CF_ASSERT_TRUE(disconnected.addUndirectedEdge(3, 4, 40.0, 80, 5, false));
    CF_ASSERT_EQ(disconnected.vertexCount(), std::size_t{4});
    CF_ASSERT_EQ(disconnected.directedEdgeCount(), std::size_t{4});
    CF_ASSERT_FALSE(disconnected.hasEdge(1, 3));
    CF_ASSERT_FALSE(disconnected.hasEdge(2, 4));
}

void testDirectedUndirectedAndEdgeAttributes() {
    Graph g;
    g.addVertex(1, "Entrance", ZoneType::Entrance, 300);
    g.addVertex(2, "Security Check", ZoneType::SecurityCheck, 150);
    g.addVertex(3, "Emergency Exit", ZoneType::EmergencyExit, 400);

    CF_ASSERT_TRUE(g.addDirectedEdge(1, 2, 15.5, 100, 42, false));
    CF_ASSERT_TRUE(g.hasEdge(1, 2));
    CF_ASSERT_FALSE(g.hasEdge(2, 1));

    EdgeInfo info{};
    CF_ASSERT_TRUE(g.findEdge(1, 2, info));
    CF_ASSERT_NEAR(info.distance, 15.5, 1e-9);
    CF_ASSERT_EQ(info.capacity, 100);
    CF_ASSERT_EQ(info.load, 42);
    CF_ASSERT_FALSE(info.blocked);

    CF_ASSERT_TRUE(g.addUndirectedEdge(2, 3, 30.0, 200, 0, false));
    CF_ASSERT_TRUE(g.hasEdge(2, 3));
    CF_ASSERT_TRUE(g.hasEdge(3, 2));
    CF_ASSERT_EQ(g.directedEdgeCount(), std::size_t{3});

    CF_ASSERT_TRUE(g.setEdgeBlocked(2, 3, true, true));
    CF_ASSERT_TRUE(g.findEdge(2, 3, info));
    CF_ASSERT_TRUE(info.blocked);
    CF_ASSERT_TRUE(g.findEdge(3, 2, info));
    CF_ASSERT_TRUE(info.blocked);

    CF_ASSERT_TRUE(g.setEdgeLoad(2, 3, 75, true));
    CF_ASSERT_TRUE(g.findEdge(3, 2, info));
    CF_ASSERT_EQ(info.load, 75);

    CF_ASSERT_TRUE(g.updateDirectedEdge(1, 2, 18.0, 120, 60, true));
    CF_ASSERT_TRUE(g.findEdge(1, 2, info));
    CF_ASSERT_NEAR(info.distance, 18.0, 1e-9);
    CF_ASSERT_EQ(info.capacity, 120);
    CF_ASSERT_EQ(info.load, 60);
    CF_ASSERT_TRUE(info.blocked);
}

void testDuplicateAndInvalidOperations() {
    Graph g;
    CF_ASSERT_THROWS(g.addVertex(-1, "Bad"), std::invalid_argument);
    CF_ASSERT_THROWS(g.addVertex(1, "BadCap", ZoneType::Generic, -5), std::invalid_argument);
    CF_ASSERT_THROWS(g.getVertex(99), std::invalid_argument);
    CF_ASSERT_THROWS(g.getNeighbors(99), std::invalid_argument);

    CF_ASSERT_TRUE(g.addVertex(1, "A"));
    CF_ASSERT_FALSE(g.addVertex(1, "Duplicate A"));
    CF_ASSERT_TRUE(g.addVertex(2, "B"));
    CF_ASSERT_TRUE(g.addVertex(3, "C"));

    CF_ASSERT_THROWS(g.addDirectedEdge(1, 99, 10.0), std::invalid_argument);
    CF_ASSERT_THROWS(g.addDirectedEdge(99, 1, 10.0), std::invalid_argument);
    CF_ASSERT_THROWS(g.addDirectedEdge(1, 1, 10.0), std::invalid_argument);
    CF_ASSERT_THROWS(g.addDirectedEdge(1, 2, -1.0), std::invalid_argument);
    CF_ASSERT_THROWS(g.addDirectedEdge(1, 2, 5.0, -1, 0, false), std::invalid_argument);
    CF_ASSERT_THROWS(g.addDirectedEdge(1, 2, 5.0, 10, -2, false), std::invalid_argument);

    CF_ASSERT_TRUE(g.addDirectedEdge(1, 2, 12.0));
    CF_ASSERT_FALSE(g.addDirectedEdge(1, 2, 99.0)); // Duplicate prevented.

    // Atomic duplicate check for undirected edge when 1 -> 2 already exists.
    CF_ASSERT_FALSE(g.addUndirectedEdge(1, 2, 12.0));
    CF_ASSERT_FALSE(g.hasEdge(2, 1));

    CF_ASSERT_FALSE(g.removeDirectedEdge(2, 3));
    CF_ASSERT_FALSE(g.removeVertex(999));
}

void testDeletionsAndSlotReuseAndCopyMove() {
    Graph g(2);
    for (int i = 0; i < 6; ++i) {
        CF_ASSERT_TRUE(g.addVertex(100 + i, "Zone"));
    }
    CF_ASSERT_TRUE(g.addUndirectedEdge(100, 101, 5.0));
    CF_ASSERT_TRUE(g.addUndirectedEdge(101, 102, 7.0));
    CF_ASSERT_TRUE(g.addDirectedEdge(103, 101, 9.0));

    CF_ASSERT_TRUE(g.removeVertex(101));
    CF_ASSERT_FALSE(g.hasVertex(101));
    CF_ASSERT_FALSE(g.hasEdge(100, 101));
    CF_ASSERT_FALSE(g.hasEdge(102, 101));
    CF_ASSERT_FALSE(g.hasEdge(103, 101));
    CF_ASSERT_EQ(g.vertexCount(), std::size_t{5});
    CF_ASSERT_EQ(g.directedEdgeCount(), std::size_t{0});

    // Reuse freed slot.
    CF_ASSERT_TRUE(g.addVertex(201, "Washroom", ZoneType::Washroom, 40));
    CF_ASSERT_TRUE(g.hasVertex(201));
    CF_ASSERT_TRUE(g.addDirectedEdge(100, 201, 4.0));

    // Deep copy isolation.
    Graph copied(g);
    CF_ASSERT_TRUE(copied.removeUndirectedEdge(100, 201));
    CF_ASSERT_TRUE(g.hasEdge(100, 201));
    CF_ASSERT_FALSE(copied.hasEdge(100, 201));

    Graph moved(std::move(copied));
    CF_ASSERT_TRUE(moved.hasVertex(201));
    CF_ASSERT_TRUE(copied.empty());
}

} // namespace

void registerGraphTests() {
    crowdflow::test::runTest("Graph: empty, single, and disconnected",
                             testEmptySingleAndDisconnectedGraphs);
    crowdflow::test::runTest("Graph: directed, undirected, and edge attributes",
                             testDirectedUndirectedAndEdgeAttributes);
    crowdflow::test::runTest("Graph: duplicate and invalid operations",
                             testDuplicateAndInvalidOperations);
    crowdflow::test::runTest("Graph: deletions, slot reuse, copy and move",
                             testDeletionsAndSlotReuseAndCopyMove);
}
