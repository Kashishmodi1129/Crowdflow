#include "simulation/venue_template.hpp"
#include "test_framework.hpp"

using namespace crowdflow::sim;

namespace {

void testAllSixVenueTemplatesValid() {
    const VenueTemplateType types[] = {
        VenueTemplateType::STADIUM,
        VenueTemplateType::COLLEGE_FEST,
        VenueTemplateType::CONCERT,
        VenueTemplateType::RELIGIOUS_GATHERING,
        VenueTemplateType::EXHIBITION_CONVENTION,
        VenueTemplateType::LARGE_PUBLIC_EVENT,
    };

    for (VenueTemplateType t : types) {
        const VenueTopology topo = buildVenueTemplate(t);
        const VenueTemplateValidationResult val = validateVenueTopology(topo);
        CF_ASSERT_TRUE(val.valid);
        CF_ASSERT_TRUE(val.errors.empty());
        CF_ASSERT_TRUE(val.disconnected_zone_ids.empty());
        CF_ASSERT_TRUE(topo.zones.size() >= 10);
        CF_ASSERT_TRUE(topo.graph.directedEdgeCount() >= 20);
    }

    const auto summaries = listVenueTemplates();
    CF_ASSERT_EQ(summaries.size(), std::size_t{6});
}

void testDisconnectedZoneDetection() {
    VenueTopology broken = buildVenueTemplate(VenueTemplateType::COLLEGE_FEST);
    broken.graph.addVertex(999, "Disconnected Pavilion", crowdflow::dsa::ZoneType::Generic, 50);
    ZoneState extra;
    extra.id = 999;
    extra.name = "Disconnected Pavilion";
    extra.zone_type = SimZoneType::GENERAL;
    extra.max_capacity = 50;
    extra.resetRuntimeState(16);
    broken.zones.pushBack(std::move(extra));

    const VenueTemplateValidationResult val = validateVenueTopology(broken);
    CF_ASSERT_FALSE(val.valid);
    CF_ASSERT_EQ(val.disconnected_zone_ids.size(), std::size_t{1});
    CF_ASSERT_EQ(val.disconnected_zone_ids[0], 999);
}

} // namespace

void registerVenueTemplateTests() {
    crowdflow::test::runTest("VenueTemplates: all six templates build and validate",
                             testAllSixVenueTemplatesValid);
    crowdflow::test::runTest("VenueTemplates: disconnected zone detection",
                             testDisconnectedZoneDetection);
}
