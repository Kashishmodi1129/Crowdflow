#include "heap/binary_heap.hpp"
#include "test_framework.hpp"

#include <stdexcept>

using namespace crowdflow::dsa;

namespace {

void testMinAndMaxHeapOrdering() {
    MinHeap<int> min_h;
    CF_ASSERT_TRUE(min_h.empty());
    CF_ASSERT_THROWS(min_h.peek(), std::underflow_error);
    CF_ASSERT_THROWS(min_h.extract(), std::underflow_error);

    const int values[] = {42, 7, 19, 3, 25, 1, 14};
    for (int v : values) {
        min_h.insert(v);
    }
    CF_ASSERT_EQ(min_h.size(), std::size_t{7});
    CF_ASSERT_EQ(min_h.peek(), 1);

    const int expected_min[] = {1, 3, 7, 14, 19, 25, 42};
    for (int exp : expected_min) {
        CF_ASSERT_EQ(min_h.extract(), exp);
    }
    CF_ASSERT_TRUE(min_h.empty());

    MaxHeap<int> max_h;
    for (int v : values) {
        max_h.insert(v);
    }
    CF_ASSERT_EQ(max_h.peek(), 42);
    const int expected_max[] = {42, 25, 19, 14, 7, 3, 1};
    for (int exp : expected_max) {
        CF_ASSERT_EQ(max_h.extract(), exp);
    }
    CF_ASSERT_TRUE(max_h.empty());
}

void testDuplicatePrioritiesAndHeapify() {
    const int items[] = {5, 2, 5, 1, 2, 9, 1, 5};
    MinHeap<int> min_h(items, 8);
    CF_ASSERT_EQ(min_h.size(), std::size_t{8});
    const int sorted_asc[] = {1, 1, 2, 2, 5, 5, 5, 9};
    for (int exp : sorted_asc) {
        CF_ASSERT_EQ(min_h.extract(), exp);
    }

    MaxHeap<int> max_h;
    max_h.heapify(items, 8);
    const int sorted_desc[] = {9, 5, 5, 5, 2, 2, 1, 1};
    for (int exp : sorted_desc) {
        CF_ASSERT_EQ(max_h.extract(), exp);
    }

    CF_ASSERT_THROWS(max_h.heapify(nullptr, 3), std::invalid_argument);
    max_h.heapify(nullptr, 0);
    CF_ASSERT_TRUE(max_h.empty());
}

void testHeapCopyMoveAndGrow() {
    MinHeap<int> h(2);
    for (int i = 20; i >= 1; --i) {
        h.insert(i);
    }
    CF_ASSERT_EQ(h.size(), std::size_t{20});
    CF_ASSERT_EQ(h.peek(), 1);

    MinHeap<int> copy(h);
    CF_ASSERT_EQ(copy.extract(), 1);
    CF_ASSERT_EQ(h.peek(), 1);

    MinHeap<int> moved(std::move(copy));
    CF_ASSERT_EQ(moved.extract(), 2);
    CF_ASSERT_TRUE(copy.empty());
}

} // namespace

void registerBinaryHeapTests() {
    crowdflow::test::runTest("BinaryHeap: min and max heap ordering", testMinAndMaxHeapOrdering);
    crowdflow::test::runTest("BinaryHeap: duplicate priorities and O(n) heapify",
                             testDuplicatePrioritiesAndHeapify);
    crowdflow::test::runTest("BinaryHeap: growth, copy, and move", testHeapCopyMoveAndGrow);
}
