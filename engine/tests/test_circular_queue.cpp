#include "queue/circular_queue.hpp"
#include "test_framework.hpp"

#include <stdexcept>
#include <string>

using namespace crowdflow::dsa;

namespace {

void testEmptyAndFullBoundedQueue() {
    CF_ASSERT_THROWS(CircularQueue<int>(0), std::invalid_argument);

    CircularQueue<int> q(3, false);
    CF_ASSERT_TRUE(q.empty());
    CF_ASSERT_FALSE(q.full());
    CF_ASSERT_EQ(q.size(), std::size_t{0});
    CF_ASSERT_THROWS(q.front(), std::underflow_error);
    CF_ASSERT_THROWS(q.rear(), std::underflow_error);
    CF_ASSERT_THROWS(q.dequeue(), std::underflow_error);

    q.enqueue(10);
    q.enqueue(20);
    q.enqueue(30);
    CF_ASSERT_TRUE(q.full());
    CF_ASSERT_EQ(q.front(), 10);
    CF_ASSERT_EQ(q.rear(), 30);
    CF_ASSERT_FALSE(q.tryEnqueue(40));
    CF_ASSERT_THROWS(q.enqueue(40), std::overflow_error);

    CF_ASSERT_EQ(q.dequeue(), 10);
    CF_ASSERT_FALSE(q.full());
    CF_ASSERT_TRUE(q.tryEnqueue(40));
    CF_ASSERT_TRUE(q.full());
    CF_ASSERT_EQ(q.front(), 20);
    CF_ASSERT_EQ(q.rear(), 40);
}

void testWraparoundAndAutoResize() {
    CircularQueue<int> q(4, true);
    q.enqueue(1);
    q.enqueue(2);
    q.enqueue(3);
    CF_ASSERT_EQ(q.dequeue(), 1);
    CF_ASSERT_EQ(q.dequeue(), 2);

    // Wrap tail around index 0 before resizing.
    q.enqueue(4);
    q.enqueue(5);
    q.enqueue(6);
    CF_ASSERT_TRUE(q.full());
    CF_ASSERT_EQ(q.front(), 3);
    CF_ASSERT_EQ(q.rear(), 6);

    // Trigger resize while wrapped around.
    q.enqueue(7);
    CF_ASSERT_EQ(q.capacity(), std::size_t{8});
    CF_ASSERT_EQ(q.size(), std::size_t{5});
    CF_ASSERT_EQ(q.front(), 3);
    CF_ASSERT_EQ(q.rear(), 7);

    for (int expected = 3; expected <= 7; ++expected) {
        CF_ASSERT_EQ(q.dequeue(), expected);
    }
    CF_ASSERT_TRUE(q.empty());
}

void testInvalidResizeAndCopyMove() {
    CircularQueue<std::string> q(4, true);
    q.enqueue("visitor-1");
    q.enqueue("visitor-2");
    q.enqueue("visitor-3");

    CF_ASSERT_THROWS(q.resize(0), std::invalid_argument);
    CF_ASSERT_THROWS(q.resize(2), std::invalid_argument);

    q.resize(6);
    CF_ASSERT_EQ(q.capacity(), std::size_t{6});
    CF_ASSERT_EQ(q.front(), std::string("visitor-1"));

    CircularQueue<std::string> copy(q);
    CF_ASSERT_EQ(copy.dequeue(), std::string("visitor-1"));
    CF_ASSERT_EQ(q.front(), std::string("visitor-1"));

    CircularQueue<std::string> moved(std::move(copy));
    CF_ASSERT_EQ(moved.size(), std::size_t{2});
    CF_ASSERT_EQ(moved.dequeue(), std::string("visitor-2"));
    CF_ASSERT_TRUE(copy.empty());
}

} // namespace

void registerCircularQueueTests() {
    crowdflow::test::runTest("CircularQueue: empty and full bounded behavior",
                             testEmptyAndFullBoundedQueue);
    crowdflow::test::runTest("CircularQueue: wraparound and safe resizing",
                             testWraparoundAndAutoResize);
    crowdflow::test::runTest("CircularQueue: invalid resize, copy, and move",
                             testInvalidResizeAndCopyMove);
}
