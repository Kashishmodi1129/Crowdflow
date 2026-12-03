#pragma once

#include <cmath>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>

namespace crowdflow::test {

struct TestStats {
    int passed = 0;
    int failed = 0;
};

inline TestStats& globalStats() {
    static TestStats stats;
    return stats;
}

inline void fail(const char* expr, const char* file, int line, const std::string& msg = "") {
    std::ostringstream oss;
    oss << file << ":" << line << " assertion failed: " << expr;
    if (!msg.empty()) {
        oss << " (" << msg << ")";
    }
    throw std::runtime_error(oss.str());
}

template <typename Fn>
void runTest(const char* name, Fn fn) {
    try {
        fn();
        ++globalStats().passed;
        std::cout << "[PASS] " << name << "\n";
    } catch (const std::exception& ex) {
        ++globalStats().failed;
        std::cerr << "[FAIL] " << name << " -> " << ex.what() << "\n";
    } catch (...) {
        ++globalStats().failed;
        std::cerr << "[FAIL] " << name << " -> unknown exception\n";
    }
}

} // namespace crowdflow::test

#define CF_ASSERT_TRUE(cond)                                                     \
    do {                                                                         \
        if (!(cond)) {                                                           \
            ::crowdflow::test::fail(#cond, __FILE__, __LINE__);                  \
        }                                                                        \
    } while (false)

#define CF_ASSERT_FALSE(cond) CF_ASSERT_TRUE(!(cond))

#define CF_ASSERT_EQ(a, b)                                                       \
    do {                                                                         \
        if (!((a) == (b))) {                                                     \
            ::crowdflow::test::fail(#a " == " #b, __FILE__, __LINE__);           \
        }                                                                        \
    } while (false)

#define CF_ASSERT_NEAR(a, b, eps)                                                \
    do {                                                                         \
        if (std::fabs((a) - (b)) > (eps)) {                                      \
            ::crowdflow::test::fail(#a " ~= " #b, __FILE__, __LINE__);           \
        }                                                                        \
    } while (false)

#define CF_ASSERT_THROWS(expr, exc_type)                                         \
    do {                                                                         \
        bool threw = false;                                                      \
        try {                                                                    \
            (void)(expr);                                                        \
        } catch (const exc_type&) {                                              \
            threw = true;                                                        \
        }                                                                        \
        if (!threw) {                                                            \
            ::crowdflow::test::fail(                                             \
                #expr " throws " #exc_type, __FILE__, __LINE__);                 \
        }                                                                        \
    } while (false)
