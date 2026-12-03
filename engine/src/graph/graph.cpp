#include "graph/graph.hpp"

#include <cmath>
#include <stdexcept>
#include <utility>

namespace crowdflow::dsa {

const char* zoneTypeToString(ZoneType type) noexcept {
    switch (type) {
        case ZoneType::Generic:
            return "Generic";
        case ZoneType::Entrance:
            return "Entrance";
        case ZoneType::Exit:
            return "Exit";
        case ZoneType::EmergencyExit:
            return "EmergencyExit";
        case ZoneType::FoodStall:
            return "FoodStall";
        case ZoneType::TicketCounter:
            return "TicketCounter";
        case ZoneType::SecurityCheck:
            return "SecurityCheck";
        case ZoneType::Stage:
            return "Stage";
        case ZoneType::Washroom:
            return "Washroom";
        case ZoneType::MedicalBooth:
            return "MedicalBooth";
        case ZoneType::Junction:
            return "Junction";
    }
    return "Generic";
}

Graph::Graph(std::size_t initial_vertex_capacity)
    : slot_capacity_(initial_vertex_capacity > 0 ? initial_vertex_capacity : 16),
      id_to_slot_(slot_capacity_ * 2) {
    slots_ = new VertexSlot[slot_capacity_];
}

Graph::~Graph() {
    clear();
    delete[] slots_;
}

Graph::Graph(const Graph& other)
    : slot_count_(other.slot_count_),
      slot_capacity_(other.slot_capacity_),
      free_head_(other.free_head_),
      vertex_count_(other.vertex_count_),
      directed_edge_count_(other.directed_edge_count_),
      id_to_slot_(other.id_to_slot_) {
    slots_ = slot_capacity_ > 0 ? new VertexSlot[slot_capacity_] : nullptr;
    try {
        for (std::size_t i = 0; i < slot_count_; ++i) {
            slots_[i].active = other.slots_[i].active;
            slots_[i].vertex = other.slots_[i].vertex;
            slots_[i].next_free = other.slots_[i].next_free;
            slots_[i].head = nullptr;

            // Deep-copy adjacency list while preserving edge order.
            EdgeNode* tail = nullptr;
            for (EdgeNode* curr = other.slots_[i].head; curr != nullptr; curr = curr->next) {
                EdgeNode* cloned = new EdgeNode{
                    curr->to, curr->distance, curr->capacity, curr->load, curr->blocked, nullptr};
                if (slots_[i].head == nullptr) {
                    slots_[i].head = cloned;
                } else {
                    tail->next = cloned;
                }
                tail = cloned;
            }
        }
    } catch (...) {
        clear();
        delete[] slots_;
        slots_ = nullptr;
        throw;
    }
}

Graph& Graph::operator=(const Graph& other) {
    if (this == &other) {
        return *this;
    }
    Graph copy(other);
    swap(copy);
    return *this;
}

Graph::Graph(Graph&& other) noexcept
    : slots_(other.slots_),
      slot_count_(other.slot_count_),
      slot_capacity_(other.slot_capacity_),
      free_head_(other.free_head_),
      vertex_count_(other.vertex_count_),
      directed_edge_count_(other.directed_edge_count_),
      id_to_slot_(std::move(other.id_to_slot_)) {
    other.slots_ = nullptr;
    other.slot_count_ = 0;
    other.slot_capacity_ = 0;
    other.free_head_ = kInvalidSlot;
    other.vertex_count_ = 0;
    other.directed_edge_count_ = 0;
}

Graph& Graph::operator=(Graph&& other) noexcept {
    if (this == &other) {
        return *this;
    }
    clear();
    delete[] slots_;

    slots_ = other.slots_;
    slot_count_ = other.slot_count_;
    slot_capacity_ = other.slot_capacity_;
    free_head_ = other.free_head_;
    vertex_count_ = other.vertex_count_;
    directed_edge_count_ = other.directed_edge_count_;
    id_to_slot_ = std::move(other.id_to_slot_);

    other.slots_ = nullptr;
    other.slot_count_ = 0;
    other.slot_capacity_ = 0;
    other.free_head_ = kInvalidSlot;
    other.vertex_count_ = 0;
    other.directed_edge_count_ = 0;
    return *this;
}

void Graph::swap(Graph& other) noexcept {
    std::swap(slots_, other.slots_);
    std::swap(slot_count_, other.slot_count_);
    std::swap(slot_capacity_, other.slot_capacity_);
    std::swap(free_head_, other.free_head_);
    std::swap(vertex_count_, other.vertex_count_);
    std::swap(directed_edge_count_, other.directed_edge_count_);
    id_to_slot_.swap(other.id_to_slot_);
}

bool Graph::addVertex(int id, const std::string& name, ZoneType type, int capacity) {
    if (id < 0) {
        throw std::invalid_argument("Graph::addVertex: vertex id must be non-negative");
    }
    if (capacity < 0) {
        throw std::invalid_argument("Graph::addVertex: capacity must be non-negative");
    }
    if (id_to_slot_.contains(id)) {
        return false;
    }

    std::size_t slot_idx = kInvalidSlot;
    if (free_head_ != kInvalidSlot) {
        slot_idx = free_head_;
        free_head_ = slots_[slot_idx].next_free;
    } else {
        ensureSlotCapacity(slot_count_ + 1);
        slot_idx = slot_count_++;
    }

    slots_[slot_idx].active = true;
    slots_[slot_idx].vertex = Vertex{id, name, type, capacity};
    slots_[slot_idx].head = nullptr;
    slots_[slot_idx].next_free = kInvalidSlot;

    id_to_slot_.insert(id, slot_idx);
    ++vertex_count_;
    return true;
}

bool Graph::removeVertex(int id) {
    const std::size_t* slot_ptr = id_to_slot_.search(id);
    if (slot_ptr == nullptr) {
        return false;
    }
    const std::size_t target_slot = *slot_ptr;

    // Free all outgoing edges from target_slot.
    EdgeNode* out_curr = slots_[target_slot].head;
    while (out_curr != nullptr) {
        EdgeNode* next = out_curr->next;
        delete out_curr;
        --directed_edge_count_;
        out_curr = next;
    }
    slots_[target_slot].head = nullptr;

    // Remove all incoming edges targeting id across remaining active slots.
    for (std::size_t i = 0; i < slot_count_; ++i) {
        if (i == target_slot || !slots_[i].active) {
            continue;
        }
        EdgeNode* prev = nullptr;
        EdgeNode* curr = slots_[i].head;
        while (curr != nullptr) {
            if (curr->to == id) {
                EdgeNode* victim = curr;
                curr = curr->next;
                if (prev == nullptr) {
                    slots_[i].head = curr;
                } else {
                    prev->next = curr;
                }
                delete victim;
                --directed_edge_count_;
            } else {
                prev = curr;
                curr = curr->next;
            }
        }
    }

    id_to_slot_.remove(id);
    slots_[target_slot].active = false;
    slots_[target_slot].vertex = Vertex{};
    slots_[target_slot].next_free = free_head_;
    free_head_ = target_slot;
    --vertex_count_;
    return true;
}

bool Graph::hasVertex(int id) const noexcept {
    return id_to_slot_.contains(id);
}

const Vertex* Graph::findVertex(int id) const noexcept {
    const std::size_t* slot_ptr = id_to_slot_.search(id);
    if (slot_ptr == nullptr) {
        return nullptr;
    }
    return &slots_[*slot_ptr].vertex;
}

const Vertex& Graph::getVertex(int id) const {
    const std::size_t slot_idx = requireSlot(id, "Graph::getVertex");
    return slots_[slot_idx].vertex;
}

bool Graph::addDirectedEdge(int from,
                            int to,
                            double distance,
                            int capacity,
                            int load,
                            bool blocked) {
    const std::size_t from_slot = requireSlot(from, "Graph::addDirectedEdge(from)");
    (void)requireSlot(to, "Graph::addDirectedEdge(to)");
    if (from == to) {
        throw std::invalid_argument("Graph::addDirectedEdge: self-loops are not permitted");
    }
    validateEdgeMetrics(distance, capacity, load);

    EdgeNode* tail = nullptr;
    for (EdgeNode* curr = slots_[from_slot].head; curr != nullptr; curr = curr->next) {
        if (curr->to == to) {
            return false; // Duplicate edge prevented.
        }
        tail = curr;
    }

    EdgeNode* node = new EdgeNode{to, distance, capacity, load, blocked, nullptr};
    if (tail == nullptr) {
        slots_[from_slot].head = node;
    } else {
        tail->next = node;
    }
    ++directed_edge_count_;
    return true;
}

bool Graph::addUndirectedEdge(int u,
                              int v,
                              double distance,
                              int capacity,
                              int load,
                              bool blocked) {
    const std::size_t u_slot = requireSlot(u, "Graph::addUndirectedEdge(u)");
    const std::size_t v_slot = requireSlot(v, "Graph::addUndirectedEdge(v)");
    if (u == v) {
        throw std::invalid_argument("Graph::addUndirectedEdge: self-loops are not permitted");
    }
    validateEdgeMetrics(distance, capacity, load);

    if (findEdgeNode(u_slot, v) != nullptr || findEdgeNode(v_slot, u) != nullptr) {
        return false; // Atomic duplicate check prevents half-inserted undirected edges.
    }

    addDirectedEdge(u, v, distance, capacity, load, blocked);
    addDirectedEdge(v, u, distance, capacity, load, blocked);
    return true;
}

bool Graph::addEdge(int from,
                    int to,
                    double distance,
                    bool directed,
                    int capacity,
                    int load,
                    bool blocked) {
    if (directed) {
        return addDirectedEdge(from, to, distance, capacity, load, blocked);
    }
    return addUndirectedEdge(from, to, distance, capacity, load, blocked);
}

bool Graph::updateDirectedEdge(int from,
                               int to,
                               double distance,
                               int capacity,
                               int load,
                               bool blocked) {
    const std::size_t from_slot = requireSlot(from, "Graph::updateDirectedEdge(from)");
    (void)requireSlot(to, "Graph::updateDirectedEdge(to)");
    validateEdgeMetrics(distance, capacity, load);

    EdgeNode* node = findEdgeNode(from_slot, to);
    if (node == nullptr) {
        return false;
    }
    node->distance = distance;
    node->capacity = capacity;
    node->load = load;
    node->blocked = blocked;
    return true;
}

bool Graph::setEdgeBlocked(int from, int to, bool blocked, bool both_directions) {
    const std::size_t from_slot = requireSlot(from, "Graph::setEdgeBlocked(from)");
    const std::size_t to_slot = requireSlot(to, "Graph::setEdgeBlocked(to)");

    EdgeNode* forward = findEdgeNode(from_slot, to);
    if (forward == nullptr) {
        return false;
    }
    forward->blocked = blocked;

    if (both_directions) {
        EdgeNode* reverse = findEdgeNode(to_slot, from);
        if (reverse != nullptr) {
            reverse->blocked = blocked;
        }
    }
    return true;
}

bool Graph::setEdgeLoad(int from, int to, int load, bool both_directions) {
    if (load < 0) {
        throw std::invalid_argument("Graph::setEdgeLoad: load must be non-negative");
    }
    const std::size_t from_slot = requireSlot(from, "Graph::setEdgeLoad(from)");
    const std::size_t to_slot = requireSlot(to, "Graph::setEdgeLoad(to)");

    EdgeNode* forward = findEdgeNode(from_slot, to);
    if (forward == nullptr) {
        return false;
    }
    forward->load = load;

    if (both_directions) {
        EdgeNode* reverse = findEdgeNode(to_slot, from);
        if (reverse != nullptr) {
            reverse->load = load;
        }
    }
    return true;
}

bool Graph::removeDirectedEdge(int from, int to) {
    const std::size_t from_slot = requireSlot(from, "Graph::removeDirectedEdge(from)");
    (void)requireSlot(to, "Graph::removeDirectedEdge(to)");

    EdgeNode* prev = nullptr;
    EdgeNode* curr = slots_[from_slot].head;
    while (curr != nullptr) {
        if (curr->to == to) {
            if (prev == nullptr) {
                slots_[from_slot].head = curr->next;
            } else {
                prev->next = curr->next;
            }
            delete curr;
            --directed_edge_count_;
            return true;
        }
        prev = curr;
        curr = curr->next;
    }
    return false;
}

bool Graph::removeUndirectedEdge(int u, int v) {
    (void)requireSlot(u, "Graph::removeUndirectedEdge(u)");
    (void)requireSlot(v, "Graph::removeUndirectedEdge(v)");
    const bool removed_uv = removeDirectedEdge(u, v);
    const bool removed_vu = removeDirectedEdge(v, u);
    return removed_uv || removed_vu;
}

bool Graph::hasEdge(int from, int to) const noexcept {
    const std::size_t* slot_ptr = id_to_slot_.search(from);
    if (slot_ptr == nullptr) {
        return false;
    }
    return findEdgeNode(*slot_ptr, to) != nullptr;
}

bool Graph::findEdge(int from, int to, EdgeInfo& out) const noexcept {
    const std::size_t* slot_ptr = id_to_slot_.search(from);
    if (slot_ptr == nullptr) {
        return false;
    }
    const EdgeNode* node = findEdgeNode(*slot_ptr, to);
    if (node == nullptr) {
        return false;
    }
    out = EdgeInfo{from, node->to, node->distance, node->capacity, node->load, node->blocked};
    return true;
}

DynamicArray<EdgeInfo> Graph::getNeighbors(int id) const {
    const std::size_t slot_idx = requireSlot(id, "Graph::getNeighbors");
    DynamicArray<EdgeInfo> neighbors;
    for (EdgeNode* curr = slots_[slot_idx].head; curr != nullptr; curr = curr->next) {
        neighbors.pushBack(
            EdgeInfo{id, curr->to, curr->distance, curr->capacity, curr->load, curr->blocked});
    }
    return neighbors;
}

DynamicArray<int> Graph::getVertexIds() const {
    DynamicArray<int> ids(vertex_count_);
    for (std::size_t i = 0; i < slot_count_; ++i) {
        if (slots_[i].active) {
            ids.pushBack(slots_[i].vertex.id);
        }
    }
    return ids;
}

void Graph::clear() noexcept {
    if (slots_ != nullptr) {
        for (std::size_t i = 0; i < slot_count_; ++i) {
            freeEdgeList(slots_[i].head);
            slots_[i].head = nullptr;
            slots_[i].active = false;
            slots_[i].vertex = Vertex{};
            slots_[i].next_free = kInvalidSlot;
        }
    }
    slot_count_ = 0;
    free_head_ = kInvalidSlot;
    vertex_count_ = 0;
    directed_edge_count_ = 0;
    id_to_slot_.clear();
}

void Graph::ensureSlotCapacity(std::size_t needed) {
    if (needed <= slot_capacity_) {
        return;
    }
    std::size_t new_cap = slot_capacity_ == 0 ? 16 : slot_capacity_ * 2;
    if (new_cap < needed) {
        new_cap = needed;
    }
    VertexSlot* next_slots = new VertexSlot[new_cap];
    for (std::size_t i = 0; i < slot_count_; ++i) {
        next_slots[i].active = slots_[i].active;
        next_slots[i].vertex = std::move(slots_[i].vertex);
        next_slots[i].head = slots_[i].head;
        next_slots[i].next_free = slots_[i].next_free;
        slots_[i].head = nullptr;
    }
    delete[] slots_;
    slots_ = next_slots;
    slot_capacity_ = new_cap;
}

std::size_t Graph::requireSlot(int id, const char* context) const {
    const std::size_t* slot_ptr = id_to_slot_.search(id);
    if (slot_ptr == nullptr) {
        throw std::invalid_argument(std::string(context) + ": vertex id does not exist");
    }
    return *slot_ptr;
}

void Graph::validateEdgeMetrics(double distance, int capacity, int load) {
    if (!std::isfinite(distance) || distance < 0.0) {
        throw std::invalid_argument("Graph edge distance must be finite and non-negative");
    }
    if (capacity < 0) {
        throw std::invalid_argument("Graph edge capacity must be non-negative");
    }
    if (load < 0) {
        throw std::invalid_argument("Graph edge load must be non-negative");
    }
}

Graph::EdgeNode* Graph::findEdgeNode(std::size_t from_slot, int to) const noexcept {
    for (EdgeNode* curr = slots_[from_slot].head; curr != nullptr; curr = curr->next) {
        if (curr->to == to) {
            return curr;
        }
    }
    return nullptr;
}

void Graph::freeEdgeList(EdgeNode* head) noexcept {
    while (head != nullptr) {
        EdgeNode* next = head->next;
        delete head;
        head = next;
    }
}

} // namespace crowdflow::dsa
