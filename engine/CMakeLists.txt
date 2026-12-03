cmake_minimum_required(VERSION 3.16)
project(crowdflow_engine VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(CROWDFLOW_BUILD_TESTS "Build Crowdflow C++ unit tests" ON)
option(CROWDFLOW_BUILD_EXAMPLES "Build Crowdflow C++ examples" ON)
option(CROWDFLOW_ENABLE_SANITIZERS "Enable Address/UndefinedBehavior sanitizers" OFF)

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

if(CROWDFLOW_BUILD_EXAMPLES)
    add_executable(crowdflow_phase1_demo
        examples/phase1_demo.cpp
    )
    target_link_libraries(crowdflow_phase1_demo PRIVATE crowdflow_engine)
    if(NOT MSVC)
        target_compile_options(crowdflow_phase1_demo PRIVATE -Wall -Wextra -Wpedantic)
    endif()
endif()

if(CROWDFLOW_BUILD_TESTS)
    enable_testing()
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
endif()
