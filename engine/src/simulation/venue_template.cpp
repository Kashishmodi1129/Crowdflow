#include "simulation/venue_template.hpp"

#include "algorithms/graph_algorithms.hpp"

#include <cmath>
#include <sstream>

namespace crowdflow::sim {

namespace {

void addZone(VenueTopology& topo,
             int id,
             const std::string& name,
             SimZoneType type,
             double x,
             double y,
             int max_capacity,
             int queue_capacity,
             double service_rate) {
    if (!topo.graph.addVertex(id, name, toGraphZoneType(type), max_capacity)) {
        return;
    }
    ZoneState z;
    z.id = id;
    z.name = name;
    z.zone_type = type;
    z.x = x;
    z.y = y;
    z.max_capacity = max_capacity;
    z.service_rate = service_rate;
    z.resetRuntimeState(static_cast<std::size_t>(queue_capacity > 0 ? queue_capacity : 16));

    const std::size_t idx = topo.zones.size();
    topo.zones.pushBack(std::move(z));
    topo.zone_index.insert(id, idx);
}

void addCorridor(VenueTopology& topo, int u, int v, int capacity, double min_distance = 12.0) {
    const std::size_t* u_idx = topo.zone_index.search(u);
    const std::size_t* v_idx = topo.zone_index.search(v);
    double dist = min_distance;
    if (u_idx != nullptr && v_idx != nullptr) {
        const double dx = topo.zones[*u_idx].x - topo.zones[*v_idx].x;
        const double dy = topo.zones[*u_idx].y - topo.zones[*v_idx].y;
        dist = std::max(min_distance, std::hypot(dx, dy));
    }
    topo.graph.addUndirectedEdge(u, v, dist, capacity, 0, false);
}

void populateStadium(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::STADIUM;
    topo.summary.id = "STADIUM";
    topo.summary.name = "Stadium and Sports Arena";
    topo.summary.description =
        "Multi-gate sports stadium with dual security lanes, concourse food stalls, seating stands, main arena, medical booth, and north/south emergency exits.";
    topo.summary.default_population = 180;
    topo.summary.default_arrival_rate = 24.0;
    topo.summary.default_duration_seconds = 360.0;
    topo.summary.default_blocked_from = 4;
    topo.summary.default_blocked_to = 10;
    topo.summary.default_selected_zone_id = 6;

    addZone(topo, 1, "Main Entrance", SimZoneType::ENTRANCE, 10.0, 50.0, 500, 120, 0.0);
    addZone(topo, 2, "Gate North", SimZoneType::ENTRANCE, 25.0, 15.0, 300, 100, 0.0);
    addZone(topo, 3, "Gate South", SimZoneType::ENTRANCE, 25.0, 85.0, 300, 100, 0.0);
    addZone(topo, 4, "Security Check A", SimZoneType::SECURITY_CHECK, 35.0, 35.0, 180, 150, 22.0);
    addZone(topo, 5, "Security Check B", SimZoneType::SECURITY_CHECK, 35.0, 65.0, 180, 150, 22.0);
    addZone(topo, 6, "Food Stall A", SimZoneType::FOOD_STALL, 55.0, 20.0, 100, 120, 10.0);
    addZone(topo, 7, "Food Stall B", SimZoneType::FOOD_STALL, 55.0, 80.0, 100, 120, 10.0);
    addZone(topo, 8, "Seating Stand East", SimZoneType::GENERAL, 75.0, 25.0, 600, 80, 0.0);
    addZone(topo, 9, "Seating Stand West", SimZoneType::GENERAL, 75.0, 75.0, 600, 80, 0.0);
    addZone(topo, 10, "Main Arena", SimZoneType::ARENA, 70.0, 50.0, 1200, 100, 0.0);
    addZone(topo, 11, "Washrooms", SimZoneType::WASHROOM, 50.0, 50.0, 80, 80, 16.0);
    addZone(topo, 12, "Medical Booth", SimZoneType::MEDICAL, 88.0, 50.0, 40, 40, 8.0);
    addZone(topo, 13, "Emergency Exit North", SimZoneType::EMERGENCY_EXIT, 95.0, 15.0, 500, 80, 0.0);
    addZone(topo, 14, "Emergency Exit South", SimZoneType::EMERGENCY_EXIT, 95.0, 85.0, 500, 80, 0.0);

    addCorridor(topo, 1, 4, 140);
    addCorridor(topo, 1, 5, 140);
    addCorridor(topo, 2, 4, 120);
    addCorridor(topo, 3, 5, 120);
    addCorridor(topo, 4, 6, 110);
    addCorridor(topo, 4, 10, 150);
    addCorridor(topo, 4, 11, 90);
    addCorridor(topo, 5, 7, 110);
    addCorridor(topo, 5, 10, 150);
    addCorridor(topo, 5, 11, 90);
    addCorridor(topo, 6, 8, 120);
    addCorridor(topo, 6, 10, 110);
    addCorridor(topo, 7, 9, 120);
    addCorridor(topo, 7, 10, 110);
    addCorridor(topo, 8, 10, 180);
    addCorridor(topo, 9, 10, 180);
    addCorridor(topo, 8, 13, 200);
    addCorridor(topo, 9, 14, 200);
    addCorridor(topo, 10, 12, 100);
    addCorridor(topo, 12, 13, 140);
    addCorridor(topo, 12, 14, 140);
    addCorridor(topo, 11, 10, 100);
}

void populateCollegeFest(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::COLLEGE_FEST;
    topo.summary.id = "COLLEGE_FEST";
    topo.summary.name = "College Festival and Campus Event";
    topo.summary.description =
        "Campus fest grounds featuring main entrance, registration counter, three food stalls, north/south activity zones, main stage, washrooms, medical booth, and emergency exits.";
    topo.summary.default_population = 140;
    topo.summary.default_arrival_rate = 20.0;
    topo.summary.default_duration_seconds = 300.0;
    topo.summary.default_blocked_from = 2;
    topo.summary.default_blocked_to = 4;
    topo.summary.default_selected_zone_id = 3;

    addZone(topo, 1, "Main Entrance", SimZoneType::ENTRANCE, 10.0, 50.0, 400, 100, 0.0);
    addZone(topo, 2, "Registration Desk", SimZoneType::TICKET_COUNTER, 25.0, 50.0, 150, 150, 16.0);
    addZone(topo, 3, "Food Stall A", SimZoneType::FOOD_STALL, 45.0, 20.0, 90, 120, 8.0);
    addZone(topo, 4, "Food Stall B", SimZoneType::FOOD_STALL, 45.0, 50.0, 90, 120, 8.0);
    addZone(topo, 5, "Food Stall C", SimZoneType::FOOD_STALL, 45.0, 80.0, 90, 120, 8.0);
    addZone(topo, 6, "Activity Zone North", SimZoneType::GENERAL, 65.0, 25.0, 250, 60, 0.0);
    addZone(topo, 7, "Activity Zone South", SimZoneType::GENERAL, 65.0, 75.0, 250, 60, 0.0);
    addZone(topo, 8, "Main Stage", SimZoneType::STAGE, 78.0, 50.0, 900, 100, 0.0);
    addZone(topo, 9, "Washrooms", SimZoneType::WASHROOM, 60.0, 50.0, 60, 80, 14.0);
    addZone(topo, 10, "Medical Booth", SimZoneType::MEDICAL, 85.0, 20.0, 35, 40, 8.0);
    addZone(topo, 11, "Emergency Exit East", SimZoneType::EMERGENCY_EXIT, 95.0, 50.0, 450, 80, 0.0);
    addZone(topo, 12, "Emergency Exit West", SimZoneType::EMERGENCY_EXIT, 30.0, 10.0, 400, 80, 0.0);

    addCorridor(topo, 1, 2, 130);
    addCorridor(topo, 1, 3, 90);
    addCorridor(topo, 1, 5, 90);
    addCorridor(topo, 2, 3, 100);
    addCorridor(topo, 2, 4, 110);
    addCorridor(topo, 2, 5, 100);
    addCorridor(topo, 3, 6, 100);
    addCorridor(topo, 3, 12, 140);
    addCorridor(topo, 4, 6, 100);
    addCorridor(topo, 4, 9, 100);
    addCorridor(topo, 4, 7, 100);
    addCorridor(topo, 5, 7, 100);
    addCorridor(topo, 6, 8, 150);
    addCorridor(topo, 6, 10, 90);
    addCorridor(topo, 7, 8, 150);
    addCorridor(topo, 9, 8, 120);
    addCorridor(topo, 8, 11, 200);
    addCorridor(topo, 10, 11, 140);
    addCorridor(topo, 7, 11, 160);
}

void populateConcert(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::CONCERT;
    topo.summary.id = "CONCERT";
    topo.summary.name = "Music Concert and Live Performance";
    topo.summary.description =
        "Live music venue with west/east gates, security screening, standing and VIP zones, main stage, food stalls, washrooms, medical booth, and exits.";
    topo.summary.default_population = 180;
    topo.summary.default_arrival_rate = 24.0;
    topo.summary.default_duration_seconds = 360.0;
    topo.summary.default_blocked_from = 3;
    topo.summary.default_blocked_to = 4;
    topo.summary.default_selected_zone_id = 7;

    addZone(topo, 1, "Entry Gate West", SimZoneType::ENTRANCE, 10.0, 35.0, 450, 100, 0.0);
    addZone(topo, 2, "Entry Gate East", SimZoneType::ENTRANCE, 10.0, 65.0, 450, 100, 0.0);
    addZone(topo, 3, "Security Screening", SimZoneType::SECURITY_CHECK, 30.0, 50.0, 220, 180, 24.0);
    addZone(topo, 4, "General Standing Area", SimZoneType::ARENA, 60.0, 50.0, 1200, 100, 0.0);
    addZone(topo, 5, "VIP Area", SimZoneType::GENERAL, 65.0, 25.0, 300, 80, 0.0);
    addZone(topo, 6, "Main Stage", SimZoneType::STAGE, 82.0, 50.0, 500, 80, 0.0);
    addZone(topo, 7, "Food Stall A", SimZoneType::FOOD_STALL, 45.0, 20.0, 90, 120, 10.0);
    addZone(topo, 8, "Food Stall B", SimZoneType::FOOD_STALL, 45.0, 80.0, 90, 120, 10.0);
    addZone(topo, 9, "Washrooms", SimZoneType::WASHROOM, 55.0, 85.0, 70, 90, 15.0);
    addZone(topo, 10, "Medical Booth", SimZoneType::MEDICAL, 80.0, 80.0, 40, 40, 8.0);
    addZone(topo, 11, "Emergency Exit North", SimZoneType::EMERGENCY_EXIT, 95.0, 20.0, 500, 80, 0.0);
    addZone(topo, 12, "Emergency Exit South", SimZoneType::EMERGENCY_EXIT, 95.0, 80.0, 500, 80, 0.0);

    addCorridor(topo, 1, 3, 150);
    addCorridor(topo, 2, 3, 150);
    addCorridor(topo, 3, 4, 180);
    addCorridor(topo, 3, 7, 110);
    addCorridor(topo, 3, 8, 110);
    addCorridor(topo, 7, 5, 110);
    addCorridor(topo, 7, 4, 110);
    addCorridor(topo, 8, 4, 110);
    addCorridor(topo, 8, 9, 100);
    addCorridor(topo, 5, 6, 120);
    addCorridor(topo, 4, 6, 200);
    addCorridor(topo, 4, 5, 140);
    addCorridor(topo, 4, 9, 120);
    addCorridor(topo, 9, 10, 100);
    addCorridor(topo, 5, 11, 180);
    addCorridor(topo, 6, 11, 180);
    addCorridor(topo, 6, 12, 180);
    addCorridor(topo, 10, 12, 160);
}

void populateReligiousGathering(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::RELIGIOUS_GATHERING;
    topo.summary.id = "RELIGIOUS_GATHERING";
    topo.summary.name = "Religious Gathering and Procession";
    topo.summary.description =
        "Procession and congregation complex with dual entry routes, queue holding zone, worship hall, hydration station, medical point, and multi-route exits.";
    topo.summary.default_population = 160;
    topo.summary.default_arrival_rate = 22.0;
    topo.summary.default_duration_seconds = 360.0;
    topo.summary.default_blocked_from = 3;
    topo.summary.default_blocked_to = 5;
    topo.summary.default_selected_zone_id = 6;

    addZone(topo, 1, "Main Entry Route", SimZoneType::ENTRANCE, 10.0, 50.0, 600, 120, 0.0);
    addZone(topo, 2, "Side Entry Route", SimZoneType::ENTRANCE, 15.0, 20.0, 350, 100, 0.0);
    addZone(topo, 3, "Queue Holding Area", SimZoneType::CORRIDOR, 32.0, 50.0, 300, 200, 20.0);
    addZone(topo, 4, "Congregation Hall North", SimZoneType::RELIGIOUS_CONGREGATION, 55.0, 28.0, 600, 100, 0.0);
    addZone(topo, 5, "Worship Central Area", SimZoneType::RELIGIOUS_CONGREGATION, 62.0, 55.0, 1000, 100, 0.0);
    addZone(topo, 6, "Drinking Water Station", SimZoneType::FOOD_STALL, 48.0, 80.0, 120, 120, 18.0);
    addZone(topo, 7, "Medical Point", SimZoneType::MEDICAL, 75.0, 82.0, 50, 50, 10.0);
    addZone(topo, 8, "Exit Route East", SimZoneType::EXIT, 92.0, 50.0, 500, 80, 0.0);
    addZone(topo, 9, "Exit Route West", SimZoneType::EXIT, 20.0, 85.0, 400, 80, 0.0);
    addZone(topo, 10, "Emergency Exit South", SimZoneType::EMERGENCY_EXIT, 88.0, 85.0, 500, 80, 0.0);

    addCorridor(topo, 1, 3, 180);
    addCorridor(topo, 2, 3, 130);
    addCorridor(topo, 2, 4, 130);
    addCorridor(topo, 3, 4, 150);
    addCorridor(topo, 3, 5, 180);
    addCorridor(topo, 3, 6, 130);
    addCorridor(topo, 4, 5, 180);
    addCorridor(topo, 4, 8, 180);
    addCorridor(topo, 5, 8, 220);
    addCorridor(topo, 5, 6, 140);
    addCorridor(topo, 5, 7, 130);
    addCorridor(topo, 6, 9, 160);
    addCorridor(topo, 6, 7, 120);
    addCorridor(topo, 7, 10, 180);
    addCorridor(topo, 8, 10, 160);
}

void populateExhibitionConvention(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::EXHIBITION_CONVENTION;
    topo.summary.id = "EXHIBITION_CONVENTION";
    topo.summary.name = "Exhibition and Convention Centre";
    topo.summary.description =
        "Convention hall layout with registration counter, spine corridor, twin exhibition halls, booth clusters, food court, washrooms, medical booth, and emergency exits.";
    topo.summary.default_population = 150;
    topo.summary.default_arrival_rate = 18.0;
    topo.summary.default_duration_seconds = 320.0;
    topo.summary.default_blocked_from = 3;
    topo.summary.default_blocked_to = 4;
    topo.summary.default_selected_zone_id = 8;

    addZone(topo, 1, "Main Entrance", SimZoneType::ENTRANCE, 10.0, 50.0, 400, 100, 0.0);
    addZone(topo, 2, "Registration Counter", SimZoneType::TICKET_COUNTER, 25.0, 50.0, 160, 160, 18.0);
    addZone(topo, 3, "Main Corridor", SimZoneType::CORRIDOR, 42.0, 50.0, 350, 80, 0.0);
    addZone(topo, 4, "Exhibition Hall A", SimZoneType::ARENA, 62.0, 30.0, 500, 80, 0.0);
    addZone(topo, 5, "Exhibition Hall B", SimZoneType::ARENA, 62.0, 70.0, 500, 80, 0.0);
    addZone(topo, 6, "Booth Cluster 1", SimZoneType::EXHIBITION_BOOTH, 78.0, 25.0, 180, 120, 14.0);
    addZone(topo, 7, "Booth Cluster 2", SimZoneType::EXHIBITION_BOOTH, 78.0, 75.0, 180, 120, 14.0);
    addZone(topo, 8, "Food Court", SimZoneType::FOOD_STALL, 42.0, 20.0, 150, 130, 12.0);
    addZone(topo, 9, "Washrooms", SimZoneType::WASHROOM, 42.0, 80.0, 80, 90, 15.0);
    addZone(topo, 10, "Medical Booth", SimZoneType::MEDICAL, 88.0, 50.0, 35, 40, 8.0);
    addZone(topo, 11, "Emergency Exit North", SimZoneType::EMERGENCY_EXIT, 92.0, 15.0, 450, 80, 0.0);
    addZone(topo, 12, "Emergency Exit East", SimZoneType::EMERGENCY_EXIT, 96.0, 50.0, 450, 80, 0.0);

    addCorridor(topo, 1, 2, 140);
    addCorridor(topo, 2, 3, 150);
    addCorridor(topo, 2, 8, 100);
    addCorridor(topo, 2, 9, 100);
    addCorridor(topo, 3, 4, 150);
    addCorridor(topo, 3, 5, 150);
    addCorridor(topo, 3, 8, 120);
    addCorridor(topo, 3, 9, 120);
    addCorridor(topo, 8, 4, 130);
    addCorridor(topo, 9, 5, 130);
    addCorridor(topo, 4, 5, 140);
    addCorridor(topo, 4, 6, 130);
    addCorridor(topo, 5, 7, 130);
    addCorridor(topo, 6, 10, 110);
    addCorridor(topo, 7, 10, 110);
    addCorridor(topo, 6, 11, 180);
    addCorridor(topo, 10, 12, 180);
    addCorridor(topo, 7, 12, 180);
}

void populateLargePublicEvent(VenueTopology& topo) {
    topo.summary.type = VenueTemplateType::LARGE_PUBLIC_EVENT;
    topo.summary.id = "LARGE_PUBLIC_EVENT";
    topo.summary.name = "Large Public Event and Temporary Venue";
    topo.summary.description =
        "Modular public gathering layout with north/south gates, ticket counter, temporary corridors, central gathering area, food stall, washrooms, medical point, and emergency exits.";
    topo.summary.default_population = 160;
    topo.summary.default_arrival_rate = 20.0;
    topo.summary.default_duration_seconds = 320.0;
    topo.summary.default_blocked_from = 4;
    topo.summary.default_blocked_to = 6;
    topo.summary.default_selected_zone_id = 7;

    addZone(topo, 1, "North Entry Gate", SimZoneType::ENTRANCE, 12.0, 25.0, 450, 100, 0.0);
    addZone(topo, 2, "South Entry Gate", SimZoneType::ENTRANCE, 12.0, 75.0, 450, 100, 0.0);
    addZone(topo, 3, "Ticket & Info Counter", SimZoneType::TICKET_COUNTER, 28.0, 50.0, 180, 160, 18.0);
    addZone(topo, 4, "Temporary Corridor West", SimZoneType::CORRIDOR, 42.0, 30.0, 300, 80, 0.0);
    addZone(topo, 5, "Temporary Corridor East", SimZoneType::CORRIDOR, 42.0, 70.0, 300, 80, 0.0);
    addZone(topo, 6, "Central Gathering Area", SimZoneType::ARENA, 62.0, 50.0, 1100, 100, 0.0);
    addZone(topo, 7, "Service Food Stall", SimZoneType::FOOD_STALL, 62.0, 20.0, 110, 120, 10.0);
    addZone(topo, 8, "Washrooms", SimZoneType::WASHROOM, 62.0, 82.0, 80, 90, 15.0);
    addZone(topo, 9, "Medical Point", SimZoneType::MEDICAL, 82.0, 75.0, 45, 45, 8.0);
    addZone(topo, 10, "Emergency Exit North", SimZoneType::EMERGENCY_EXIT, 92.0, 22.0, 500, 80, 0.0);
    addZone(topo, 11, "Emergency Exit South", SimZoneType::EMERGENCY_EXIT, 92.0, 78.0, 500, 80, 0.0);

    addCorridor(topo, 1, 3, 130);
    addCorridor(topo, 1, 4, 150);
    addCorridor(topo, 2, 3, 130);
    addCorridor(topo, 2, 5, 150);
    addCorridor(topo, 3, 4, 140);
    addCorridor(topo, 3, 5, 140);
    addCorridor(topo, 4, 6, 180);
    addCorridor(topo, 4, 7, 120);
    addCorridor(topo, 5, 6, 180);
    addCorridor(topo, 5, 8, 120);
    addCorridor(topo, 7, 6, 130);
    addCorridor(topo, 7, 10, 180);
    addCorridor(topo, 8, 6, 130);
    addCorridor(topo, 8, 9, 110);
    addCorridor(topo, 6, 10, 200);
    addCorridor(topo, 6, 11, 200);
    addCorridor(topo, 9, 11, 160);
}

} // namespace

VenueTopology buildVenueTemplate(VenueTemplateType type) {
    VenueTopology topo;
    switch (type) {
        case VenueTemplateType::STADIUM:
            populateStadium(topo);
            break;
        case VenueTemplateType::COLLEGE_FEST:
            populateCollegeFest(topo);
            break;
        case VenueTemplateType::CONCERT:
            populateConcert(topo);
            break;
        case VenueTemplateType::RELIGIOUS_GATHERING:
            populateReligiousGathering(topo);
            break;
        case VenueTemplateType::EXHIBITION_CONVENTION:
            populateExhibitionConvention(topo);
            break;
        case VenueTemplateType::LARGE_PUBLIC_EVENT:
            populateLargePublicEvent(topo);
            break;
    }

    topo.summary.zone_count = static_cast<int>(topo.zones.size());
    topo.summary.pathway_count = static_cast<int>(topo.graph.directedEdgeCount());
    return topo;
}

VenueTemplateValidationResult validateVenueTopology(const VenueTopology& topology) {
    VenueTemplateValidationResult res;
    res.valid = true;

    if (topology.zones.empty()) {
        res.valid = false;
        res.errors.pushBack("Venue topology contains zero zones.");
        return res;
    }

    int entrance_count = 0;
    int exit_count = 0;
    int first_entrance_id = -1;

    dsa::HashTable<int, bool> seen_ids(topology.zones.size() * 2 + 8);
    for (std::size_t i = 0; i < topology.zones.size(); ++i) {
        const ZoneState& z = topology.zones[i];
        if (z.id < 0) {
            res.valid = false;
            res.errors.pushBack("Zone ID must be non-negative.");
        }
        if (!seen_ids.insertUnique(z.id, true)) {
            res.valid = false;
            res.errors.pushBack("Duplicate zone ID detected: " + std::to_string(z.id));
        }
        if (!topology.graph.hasVertex(z.id)) {
            res.valid = false;
            res.errors.pushBack("Zone missing from Graph: " + std::to_string(z.id));
        }
        if (z.max_capacity < 0 || z.queue_capacity < 0) {
            res.valid = false;
            res.errors.pushBack("Zone capacity cannot be negative for zone " + std::to_string(z.id));
        }
        if (z.zone_type == SimZoneType::ENTRANCE) {
            ++entrance_count;
            if (first_entrance_id == -1) {
                first_entrance_id = z.id;
            }
        }
        if (z.isExitZone()) {
            ++exit_count;
        }
    }

    if (entrance_count == 0) {
        res.valid = false;
        res.errors.pushBack("Venue topology must define at least one ENTRANCE zone.");
    }
    if (exit_count == 0) {
        res.valid = false;
        res.errors.pushBack("Venue topology must define at least one EXIT or EMERGENCY_EXIT zone.");
    }

    // Validate edge endpoints & capacities.
    for (std::size_t i = 0; i < topology.zones.size(); ++i) {
        const int zid = topology.zones[i].id;
        if (!topology.graph.hasVertex(zid)) {
            continue;
        }
        const dsa::DynamicArray<dsa::EdgeInfo> edges = topology.graph.getNeighbors(zid);
        for (std::size_t j = 0; j < edges.size(); ++j) {
            if (!topology.graph.hasVertex(edges[j].to)) {
                res.valid = false;
                res.errors.pushBack("Edge points to non-existent zone.");
            }
            if (edges[j].capacity <= 0 || edges[j].distance < 0.0) {
                res.valid = false;
                res.errors.pushBack("Invalid edge capacity or distance.");
            }
        }
    }

    // Connectivity check via Phase 1 BFS from the first entrance.
    if (first_entrance_id != -1) {
        const dsa::TraversalResult traversal = dsa::bfs(topology.graph, first_entrance_id, false);
        dsa::HashTable<int, bool> reachable(topology.zones.size() * 2 + 8);
        for (std::size_t i = 0; i < traversal.visit_order.size(); ++i) {
            reachable.insert(traversal.visit_order[i], true);
        }
        for (std::size_t i = 0; i < topology.zones.size(); ++i) {
            const int zid = topology.zones[i].id;
            if (!reachable.contains(zid)) {
                res.valid = false;
                res.disconnected_zone_ids.pushBack(zid);
                std::ostringstream oss;
                oss << "Zone " << zid << " (" << topology.zones[i].name
                    << ") is disconnected from entrance " << first_entrance_id;
                res.errors.pushBack(oss.str());
            }
        }
    }

    return res;
}

dsa::DynamicArray<VenueTemplateSummary> listVenueTemplates() {
    dsa::DynamicArray<VenueTemplateSummary> summaries(6);
    const VenueTemplateType all_types[] = {
        VenueTemplateType::STADIUM,
        VenueTemplateType::COLLEGE_FEST,
        VenueTemplateType::CONCERT,
        VenueTemplateType::RELIGIOUS_GATHERING,
        VenueTemplateType::EXHIBITION_CONVENTION,
        VenueTemplateType::LARGE_PUBLIC_EVENT,
    };
    for (VenueTemplateType t : all_types) {
        VenueTopology topo = buildVenueTemplate(t);
        summaries.pushBack(std::move(topo.summary));
    }
    return summaries;
}

} // namespace crowdflow::sim
