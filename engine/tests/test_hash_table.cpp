#include "hash_table/hash_table.hpp"
#include "test_framework.hpp"

#include <stdexcept>
#include <string>

using namespace crowdflow::dsa;

namespace {

struct ConstantCollider {
    std::size_t operator()(int) const noexcept { return 3; }
};

void testCollisionsAndDuplicateHandling() {
    HashTable<int, std::string, ConstantCollider> ht(8, 0.75);

    CF_ASSERT_TRUE(ht.insert(10, "Gate A"));
    CF_ASSERT_TRUE(ht.insert(20, "Stall B"));
    CF_ASSERT_TRUE(ht.insert(30, "Stage"));
    CF_ASSERT_EQ(ht.size(), std::size_t{3});

    // Duplicate key via insert updates existing entry without growing size.
    CF_ASSERT_FALSE(ht.insert(20, "Stall B Updated"));
    CF_ASSERT_EQ(ht.size(), std::size_t{3});
    CF_ASSERT_EQ(*ht.search(20), std::string("Stall B Updated"));

    // insertUnique rejects duplicate without overwriting.
    CF_ASSERT_FALSE(ht.insertUnique(20, "Should Not Overwrite"));
    CF_ASSERT_EQ(*ht.search(20), std::string("Stall B Updated"));

    CF_ASSERT_EQ(*ht.search(10), std::string("Gate A"));
    CF_ASSERT_EQ(*ht.search(30), std::string("Stage"));
    CF_ASSERT_TRUE(ht.search(99) == nullptr);
}

void testDeletionTombstonesAndReinsertion() {
    HashTable<int, int, ConstantCollider> ht(8, 0.75);

    // Keys 1, 2, 3, 4 all hash to bucket 3 and form one contiguous probe cluster.
    ht.insert(1, 100);
    ht.insert(2, 200);
    ht.insert(3, 300);
    ht.insert(4, 400);

    // Delete key 2 in the middle of the probe chain; keys 3 and 4 must remain searchable.
    CF_ASSERT_TRUE(ht.remove(2));
    CF_ASSERT_FALSE(ht.remove(2));
    CF_ASSERT_EQ(ht.size(), std::size_t{3});
    CF_ASSERT_EQ(ht.tombstoneCount(), std::size_t{1});
    CF_ASSERT_TRUE(ht.search(2) == nullptr);
    CF_ASSERT_EQ(*ht.search(3), 300);
    CF_ASSERT_EQ(*ht.search(4), 400);

    // Reinsert key 3 (must update existing slot after tombstone rather than duplicating at tombstone).
    CF_ASSERT_FALSE(ht.insert(3, 333));
    CF_ASSERT_EQ(*ht.search(3), 333);
    CF_ASSERT_EQ(ht.size(), std::size_t{3});

    // Reinsert deleted key 2 (reuses tombstone slot).
    CF_ASSERT_TRUE(ht.insert(2, 222));
    CF_ASSERT_EQ(ht.size(), std::size_t{4});
    CF_ASSERT_EQ(ht.tombstoneCount(), std::size_t{0});
    CF_ASSERT_EQ(*ht.search(2), 222);
}

void testLoadFactorAndResizingAndStringKeys() {
    CF_ASSERT_THROWS((HashTable<int, int>(8, 0.05)), std::invalid_argument);
    CF_ASSERT_THROWS((HashTable<int, int>(8, 0.99)), std::invalid_argument);

    HashTable<int, int> ht(8, 0.70);
    for (int i = 0; i < 64; ++i) {
        CF_ASSERT_TRUE(ht.insert(i, i * 10));
    }
    CF_ASSERT_EQ(ht.size(), std::size_t{64});
    CF_ASSERT_TRUE(ht.capacity() >= std::size_t{128});
    CF_ASSERT_TRUE(ht.loadFactor() <= 0.70);

    for (int i = 0; i < 64; ++i) {
        const int* val = ht.search(i);
        CF_ASSERT_TRUE(val != nullptr);
        CF_ASSERT_EQ(*val, i * 10);
    }

    // Verify tombstone purge rehash works cleanly after repeated delete/insert churn.
    for (int round = 0; round < 3; ++round) {
        for (int i = 0; i < 40; ++i) {
            ht.remove(i);
        }
        for (int i = 0; i < 40; ++i) {
            ht.insert(i + (round + 1) * 1000, i);
        }
    }
    CF_ASSERT_TRUE(ht.effectiveLoadFactor() <= 0.75);

    HashTable<std::string, int> zones;
    zones.insert("Food Stall A", 1);
    zones.insert("Emergency Exit", 2);
    CF_ASSERT_EQ(*zones.search("Food Stall A"), 1);
    CF_ASSERT_EQ(*zones.search("Emergency Exit"), 2);

    HashTable<std::string, int> copy(zones);
    CF_ASSERT_TRUE(copy.remove("Food Stall A"));
    CF_ASSERT_TRUE(zones.contains("Food Stall A"));
    CF_ASSERT_FALSE(copy.contains("Food Stall A"));
}

} // namespace

void registerHashTableTests() {
    crowdflow::test::runTest("HashTable: collisions and duplicate keys",
                             testCollisionsAndDuplicateHandling);
    crowdflow::test::runTest("HashTable: tombstones, deletion, and reinsertion",
                             testDeletionTombstonesAndReinsertion);
    crowdflow::test::runTest("HashTable: load factor, resizing, and string keys",
                             testLoadFactorAndResizingAndStringKeys);
}
