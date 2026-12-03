#include "algorithms/graph_algorithms.hpp"
#include "graph/graph.hpp"
#include "hash_table/hash_table.hpp"
#include "heap/binary_heap.hpp"
#include "queue/circular_queue.hpp"

#include <iostream>
#include <string>

int main() {
    using namespace crowdflow::dsa;

    Graph venue;
    venue.addVertex(1, "Main Entrance", ZoneType::Entrance, 500);
    venue.addVertex(2, "Ticket Counter", ZoneType::TicketCounter, 180);
    venue.addVertex(3, "Security Check", ZoneType::SecurityCheck, 220);
    venue.addVertex(4, "Food Stall A", ZoneType::FoodStall, 90);
    venue.addVertex(5, "Main Stage", ZoneType::Stage, 1500);
    venue.addVertex(6, "Emergency Exit North", ZoneType::EmergencyExit, 600);

    venue.addUndirectedEdge(1, 2, 12.0, 140, 35, false);
    venue.addUndirectedEdge(2, 3, 10.0, 140, 40, false);
    venue.addUndirectedEdge(3, 5, 18.0, 200, 60, false);
    venue.addUndirectedEdge(1, 4, 24.0, 110, 20, false);
    venue.addUndirectedEdge(4, 5, 22.0, 110, 15, false);
    venue.addUndirectedEdge(5, 6, 25.0, 320, 10, false);

    CircularQueue<std::string> ticket_line(4, true);
    ticket_line.enqueue("Visitor-101");
    ticket_line.enqueue("Visitor-102");
    ticket_line.enqueue("Visitor-103");

    MinHeap<int> priority_dispatch;
    priority_dispatch.insert(30);
    priority_dispatch.insert(10);
    priority_dispatch.insert(20);

    HashTable<std::string, int> zone_lookup;
    zone_lookup.insert("Main Entrance", 1);
    zone_lookup.insert("Emergency Exit North", 6);

    const int start_id = *zone_lookup.search("Main Entrance");
    const int exit_id = *zone_lookup.search("Emergency Exit North");

    const PathResult primary = dijkstra(venue, start_id, exit_id);
    std::cout << "Crowdflow Phase 1 DSA Demo\n";
    std::cout << "Ticket queue front: " << ticket_line.front()
              << " (size=" << ticket_line.size() << ")\n";
    std::cout << "MinHeap top priority: " << priority_dispatch.peek() << "\n";
    std::cout << "Shortest route (Main Entrance -> Emergency Exit North) cost: "
              << primary.total_cost << " m\n";

    venue.setEdgeBlocked(2, 3, true, true);
    const PathResult rerouted = dijkstra(venue, start_id, exit_id);
    std::cout << "After blocking Ticket Counter -> Security Check, rerouted cost: "
              << rerouted.total_cost << " m\n";

    return 0;
}
