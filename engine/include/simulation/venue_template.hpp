#pragma once

#include "common/dynamic_array.hpp"
#include "graph/graph.hpp"
#include "hash_table/hash_table.hpp"
#include "simulation/simulation_config.hpp"
#include "simulation/zone_state.hpp"

#include <string>

namespace crowdflow::sim {

struct VenueTemplateSummary {
    VenueTemplateType type = VenueTemplateType::COLLEGE_FEST;
    std::string id;
    std::string name;
    std::string description;
    int zone_count = 0;
    int pathway_count = 0;
    int default_population = 120;
    double default_arrival_rate = 18.0;
    double default_duration_seconds = 300.0;
    int default_blocked_from = -1;
    int default_blocked_to = -1;
    int default_selected_zone_id = -1;
};

struct VenueTemplateValidationResult {
    bool valid = false;
    dsa::DynamicArray<std::string> errors;
    dsa::DynamicArray<int> disconnected_zone_ids;
};

struct VenueTopology {
    VenueTemplateSummary summary;
    dsa::Graph graph;
    dsa::DynamicArray<ZoneState> zones;
    dsa::HashTable<int, std::size_t> zone_index;
};

[[nodiscard]] VenueTopology buildVenueTemplate(VenueTemplateType type);

[[nodiscard]] VenueTemplateValidationResult validateVenueTopology(const VenueTopology& topology);

[[nodiscard]] dsa::DynamicArray<VenueTemplateSummary> listVenueTemplates();

} // namespace crowdflow::sim
