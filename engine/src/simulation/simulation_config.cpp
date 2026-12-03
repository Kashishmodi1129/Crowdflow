#include "simulation/simulation_config.hpp"

#include <algorithm>
#include <cctype>

namespace crowdflow::sim {

namespace {

std::string toUpperAscii(const std::string& input) {
    std::string out = input;
    for (char& ch : out) {
        ch = static_cast<char>(std::toupper(static_cast<unsigned char>(ch)));
    }
    return out;
}

} // namespace

const char* venueTemplateToString(VenueTemplateType type) noexcept {
    switch (type) {
        case VenueTemplateType::STADIUM:
            return "STADIUM";
        case VenueTemplateType::COLLEGE_FEST:
            return "COLLEGE_FEST";
        case VenueTemplateType::CONCERT:
            return "CONCERT";
        case VenueTemplateType::RELIGIOUS_GATHERING:
            return "RELIGIOUS_GATHERING";
        case VenueTemplateType::EXHIBITION_CONVENTION:
            return "EXHIBITION_CONVENTION";
        case VenueTemplateType::LARGE_PUBLIC_EVENT:
            return "LARGE_PUBLIC_EVENT";
    }
    return "COLLEGE_FEST";
}

bool parseVenueTemplate(const std::string& text, VenueTemplateType& out) noexcept {
    const std::string norm = toUpperAscii(text);
    if (norm == "STADIUM") {
        out = VenueTemplateType::STADIUM;
        return true;
    }
    if (norm == "COLLEGE_FEST") {
        out = VenueTemplateType::COLLEGE_FEST;
        return true;
    }
    if (norm == "CONCERT") {
        out = VenueTemplateType::CONCERT;
        return true;
    }
    if (norm == "RELIGIOUS_GATHERING") {
        out = VenueTemplateType::RELIGIOUS_GATHERING;
        return true;
    }
    if (norm == "EXHIBITION_CONVENTION") {
        out = VenueTemplateType::EXHIBITION_CONVENTION;
        return true;
    }
    if (norm == "LARGE_PUBLIC_EVENT") {
        out = VenueTemplateType::LARGE_PUBLIC_EVENT;
        return true;
    }
    return false;
}

const char* scenarioTypeToString(ScenarioType type) noexcept {
    switch (type) {
        case ScenarioType::NORMAL_CROWD:
            return "NORMAL_CROWD";
        case ScenarioType::PEAK_HOUR_RUSH:
            return "PEAK_HOUR_RUSH";
        case ScenarioType::QUEUE_OVERLOAD:
            return "QUEUE_OVERLOAD";
        case ScenarioType::STALL_CLOSURE:
            return "STALL_CLOSURE";
        case ScenarioType::SUDDEN_CROWD_SURGE:
            return "SUDDEN_CROWD_SURGE";
        case ScenarioType::BLOCKED_PATHWAY:
            return "BLOCKED_PATHWAY";
        case ScenarioType::EMERGENCY_EVACUATION:
            return "EMERGENCY_EVACUATION";
        case ScenarioType::CUSTOM:
            return "CUSTOM";
    }
    return "NORMAL_CROWD";
}

bool parseScenarioType(const std::string& text, ScenarioType& out) noexcept {
    const std::string norm = toUpperAscii(text);
    if (norm == "NORMAL_CROWD") {
        out = ScenarioType::NORMAL_CROWD;
        return true;
    }
    if (norm == "PEAK_HOUR_RUSH") {
        out = ScenarioType::PEAK_HOUR_RUSH;
        return true;
    }
    if (norm == "QUEUE_OVERLOAD") {
        out = ScenarioType::QUEUE_OVERLOAD;
        return true;
    }
    if (norm == "STALL_CLOSURE") {
        out = ScenarioType::STALL_CLOSURE;
        return true;
    }
    if (norm == "SUDDEN_CROWD_SURGE") {
        out = ScenarioType::SUDDEN_CROWD_SURGE;
        return true;
    }
    if (norm == "BLOCKED_PATHWAY") {
        out = ScenarioType::BLOCKED_PATHWAY;
        return true;
    }
    if (norm == "EMERGENCY_EVACUATION") {
        out = ScenarioType::EMERGENCY_EVACUATION;
        return true;
    }
    if (norm == "CUSTOM") {
        out = ScenarioType::CUSTOM;
        return true;
    }
    return false;
}

const char* simulationStatusToString(SimulationStatus status) noexcept {
    switch (status) {
        case SimulationStatus::CREATED:
            return "CREATED";
        case SimulationStatus::RUNNING:
            return "RUNNING";
        case SimulationStatus::PAUSED:
            return "PAUSED";
        case SimulationStatus::COMPLETED:
            return "COMPLETED";
    }
    return "CREATED";
}

} // namespace crowdflow::sim
