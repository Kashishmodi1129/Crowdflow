cmake_minimum_required(VERSION 3.16)
project(crowdflow_engine VERSION 0.2.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(CROWDFLOW_BUILD_TESTS "Build Crowdflow C++ unit tests" ON)
option(CROWDFLOW_BUILD_EXAMPLES "Build Crowdflow C++ examples" ON)
option(CROWDFLOW_ENABLE_SANITIZERS "Enable Address/UndefinedBehavior sanitizers" OFF)

# Phase 1: Custom DSA Engine (zero STL container replacements)
add_library(crowdflow_engine STATIC
    src/hash_table/hash_table.cpp
    src/queue/circular_queue.cpp
    src/heap/binary_heap.cpp
    src/graph/graph.cpp
    src/algorithms/graph_algorithms.cpp
)

target_include_directories(crowdflow_engine
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_compile_features(crowdflow_engine PUBLIC cxx_std_20)

if(MSVC)
    target_compile_options(crowdflow_engine PRIVATE /W4 /permissive-)
else()
    target_compile_options(crowdflow_engine PRIVATE -Wall -Wextra -Wpedantic)
endif()

if(CROWDFLOW_ENABLE_SANITIZERS AND NOT MSVC)
    target_compile_options(crowdflow_engine PUBLIC -fsanitize=address,undefined -fno-omit-frame-pointer)
    target_link_options(crowdflow_engine PUBLIC -fsanitize=address,undefined)
endif()

# JSON library for Phase 2 protocol (pinned v3.11.3; uses installed package if available)
find_package(nlohmann_json 3.11.3 QUIET)
if(NOT nlohmann_json_FOUND)
    include(FetchContent)
    set(JSON_BuildTests OFF CACHE INTERNAL "")
    set(JSON_Install OFF CACHE INTERNAL "")
    FetchContent_Declare(
        nlohmann_json
        URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
        DOWNLOAD_EXTRACT_TIMESTAMP TRUE
    )
    FetchContent_MakeAvailable(nlohmann_json)
endif()

# Phase 2/5: Crowd Simulation Engine, Intelligence & Protocol Library
add_library(crowdflow_simulation STATIC
    src/simulation/agent.cpp
    src/simulation/zone_state.cpp
    src/simulation/simulation_config.cpp
    src/simulation/venue_template.cpp
    src/simulation/simulation_engine.cpp
    src/simulation/simulation_intelligence.cpp
    src/simulation/simulation_protocol.cpp
)

target_link_libraries(crowdflow_simulation
    PUBLIC
        crowdflow_engine
        nlohmann_json::nlohmann_json
)

if(MSVC)
    target_compile_options(crowdflow_simulation PRIVATE /W4 /permissive-)
else()
    target_compile_options(crowdflow_simulation PRIVATE -Wall -Wextra -Wpedantic)
endif()

# Long-running native JSON Lines process bridged by Python FastAPI
add_executable(crowdflow_sim_server
    src/simulation/main_protocol.cpp
)
target_link_libraries(crowdflow_sim_server PRIVATE crowdflow_simulation)
if(NOT MSVC)
    target_compile_options(crowdflow_sim_server PRIVATE -Wall -Wextra -Wpedantic)
endif()

if(CROWDFLOW_BUILD_EXAMPLES)
    add_executable(crowdflow_phase1_demo
        examples/phase1_demo.cpp
    )
    target_link_libraries(crowdflow_phase1_demo PRIVATE crowdflow_engine)
    if(NOT MSVC)
        target_compile_options(crowdflow_phase1_demo PRIVATE -Wall -Wextra -Wpedantic)
    endif()

    add_executable(crowdflow_phase2_demo
        examples/phase2_simulation_demo.cpp
    )
    target_link_libraries(crowdflow_phase2_demo PRIVATE crowdflow_simulation)
    if(NOT MSVC)
        target_compile_options(crowdflow_phase2_demo PRIVATE -Wall -Wextra -Wpedantic)
    endif()
endif()

if(CROWDFLOW_BUILD_TESTS)
    enable_testing()

    # Phase 1 DSA unit tests (preserved intact)
    add_executable(crowdflow_dsa_tests
        tests/test_main.cpp
        tests/test_graph.cpp
        tests/test_circular_queue.cpp
        tests/test_binary_heap.cpp
        tests/test_hash_table.cpp
        tests/test_graph_algorithms.cpp
    )
    target_link_libraries(crowdflow_dsa_tests PRIVATE crowdflow_engine)
    if(NOT MSVC)
        target_compile_options(crowdflow_dsa_tests PRIVATE -Wall -Wextra -Wpedantic)
    endif()
    add_test(NAME crowdflow_dsa_tests COMMAND crowdflow_dsa_tests)

    # Phase 2 Simulation & Protocol unit tests
    add_executable(crowdflow_sim_tests
        tests/test_sim_main.cpp
        tests/test_agent.cpp
        tests/test_venue_templates.cpp
        tests/test_simulation.cpp
        tests/test_simulation_protocol.cpp
    )
    target_link_libraries(crowdflow_sim_tests PRIVATE crowdflow_simulation)
    if(NOT MSVC)
        target_compile_options(crowdflow_sim_tests PRIVATE -Wall -Wextra -Wpedantic)
    endif()
    add_test(NAME crowdflow_sim_tests COMMAND crowdflow_sim_tests)
endif()
