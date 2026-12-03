#pragma once

#include "common/dynamic_array.hpp"
#include "hash_table/hash_table.hpp"

#include <cstddef>
#include <string>

namespace crowdflow::dsa {

/**
 * Semantic category of a venue zone represented by a graph vertex.
 */
enum class ZoneType {
    Generic,
    Entrance,
    Exit,
    EmergencyExit,
    FoodStall,
    TicketCounter,
    SecurityCheck,
    Stage,
    Washroom,
    MedicalBooth,
    Junction
};

[[nodiscard]] const char* zoneTypeToString(ZoneType type) noexcept;

/**
 * Metadata for a venue zone node.
 */
struct Vertex {
    int id = -1;
    std::string name;
    ZoneType type = ZoneType::Generic;
    int capacity = 0;
};

/**
 * Read-only snapshot of a directed pathway edge between two venue zones.
 */
struct EdgeInfo {
    int from = -1;
    int to = -1;
    double distance = 0.0;
    int capacity = 0;
    int load = 0;
    bool blocked = false;
};

/**
 * Weighted, capacity-annotated graph implemented with a manually managed
 * adjacency-list representation (raw slot array + manually allocated EdgeNodes
 * + custom open-addressed HashTable for vertex ID lookup).
 *
 * Supports both directed and undirected edges, duplicate-edge prevention,
 * explicit edge updates, blocked pathways, vertex/edge deletion, and
 * disconnected components.
 */
class Graph {
public:
    explicit Graph(std::size_t initial_vertex_capacity = 16);
    ~Graph();

    Graph(const Graph& other);
    Graph& operator=(const Graph& other);
    Graph(Graph&& other) noexcept;
    Graph& operator=(Graph&& other) noexcept;

    void swap(Graph& other) noexcept;

    /**
     * Inserts a new vertex with unique non-negative id.
     * Throws std::invalid_argument if id < 0 or capacity < 0.
     * Returns false if a vertex with id already exists.
     */
    bool addVertex(int id,
                   const std::string& name = "",
                   ZoneType type = ZoneType::Generic,
                   int capacity = 0);

    /**
     * Deletes a vertex and all incident incoming/outgoing edges.
     * Returns false if id does not exist.
     */
    bool removeVertex(int id);

    [[nodiscard]] bool hasVertex(int id) const noexcept;
    [[nodiscard]] const Vertex* findVertex(int id) const noexcept;
    [[nodiscard]] const Vertex& getVertex(int id) const;

    /**
     * Adds a directed edge from -> to.
     * Throws std::invalid_argument if either vertex is missing, from == to,
     * distance < 0, capacity < 0, or load < 0.
     * Prevents duplicates: returns false without modifying the graph if from -> to exists.
     */
    bool addDirectedEdge(int from,
                         int to,
                         double distance,
                         int capacity = 100,
                         int load = 0,
                         bool blocked = false);

    /**
     * Adds an undirected edge between u and v (two opposite directed arcs).
     * Throws std::invalid_argument under the same validation rules as addDirectedEdge.
     * Prevents duplicates atomically: returns false if either u -> v or v -> u exists.
     */
    bool addUndirectedEdge(int u,
                           int v,
                           double distance,
                           int capacity = 100,
                           int load = 0,
                           bool blocked = false);

    /**
     * Convenience wrapper supporting directed or undirected edge insertion.
     */
    bool addEdge(int from,
                 int to,
                 double distance,
                 bool directed = true,
                 int capacity = 100,
                 int load = 0,
                 bool blocked = false);

    /**
     * Updates attributes of an existing directed edge from -> to.
     * Throws std::invalid_argument if either vertex is missing or metrics are negative.
     * Returns false if the edge does not exist.
     */
    bool updateDirectedEdge(int from,
                            int to,
                            double distance,
                            int capacity,
                            int load,
                            bool blocked);

    /**
     * Sets blocked status on an existing directed edge (and optionally its reverse arc).
     * Throws std::invalid_argument if either vertex is missing.
     * Returns false if the directed edge does not exist.
     */
    bool setEdgeBlocked(int from, int to, bool blocked, bool both_directions = false);

    /**
     * Sets current crowd load on an existing directed edge (and optionally its reverse arc).
     * Throws std::invalid_argument if either vertex is missing or load < 0.
     * Returns false if the directed edge does not exist.
     */
    bool setEdgeLoad(int from, int to, int load, bool both_directions = false);

    /**
     * Removes directed edge from -> to.
     * Throws std::invalid_argument if either vertex does not exist.
     * Returns false if no edge from -> to existed.
     */
    bool removeDirectedEdge(int from, int to);

    /**
     * Removes both u -> v and v -> u if present.
     * Throws std::invalid_argument if either vertex does not exist.
     * Returns true if at least one arc was removed.
     */
    bool removeUndirectedEdge(int u, int v);

    [[nodiscard]] bool hasEdge(int from, int to) const noexcept;
    [[nodiscard]] bool findEdge(int from, int to, EdgeInfo& out) const noexcept;

    /**
     * Returns outgoing edges from vertex id in insertion order.
     * Throws std::invalid_argument if vertex id does not exist.
     */
    [[nodiscard]] DynamicArray<EdgeInfo> getNeighbors(int id) const;

    /**
     * Returns all active vertex IDs in slot order.
     */
    [[nodiscard]] DynamicArray<int> getVertexIds() const;

    [[nodiscard]] std::size_t vertexCount() const noexcept { return vertex_count_; }
    [[nodiscard]] std::size_t directedEdgeCount() const noexcept { return directed_edge_count_; }
    [[nodiscard]] bool empty() const noexcept { return vertex_count_ == 0; }

    void clear() noexcept;

private:
    struct EdgeNode {
        int to = -1;
        double distance = 0.0;
        int capacity = 0;
        int load = 0;
        bool blocked = false;
        EdgeNode* next = nullptr;
    };

    static constexpr std::size_t kInvalidSlot = static_cast<std::size_t>(-1);

    struct VertexSlot {
        bool active = false;
        Vertex vertex{};
        EdgeNode* head = nullptr;
        std::size_t next_free = kInvalidSlot;
    };

    void ensureSlotCapacity(std::size_t needed);
    [[nodiscard]] std::size_t requireSlot(int id, const char* context) const;
    static void validateEdgeMetrics(double distance, int capacity, int load);
    [[nodiscard]] EdgeNode* findEdgeNode(std::size_t from_slot, int to) const noexcept;
    static void freeEdgeList(EdgeNode* head) noexcept;

    VertexSlot* slots_ = nullptr;
    std::size_t slot_count_ = 0;
    std::size_t slot_capacity_ = 0;
    std::size_t free_head_ = kInvalidSlot;
    std::size_t vertex_count_ = 0;
    std::size_t directed_edge_count_ = 0;
    HashTable<int, std::size_t> id_to_slot_;
};

} // namespace crowdflow::dsa
