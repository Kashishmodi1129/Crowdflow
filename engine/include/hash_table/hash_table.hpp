#pragma once

#include <cstddef>
#include <cstdint>
#include <memory>
#include <new>
#include <stdexcept>
#include <string>
#include <type_traits>
#include <utility>

namespace crowdflow::dsa {

/**
 * Deterministic 64-bit hash functors used by HashTable when no custom hasher is supplied.
 */
template <typename K, typename Enable = void>
struct DefaultHash;

template <typename K>
struct DefaultHash<K, std::enable_if_t<std::is_integral_v<K>>> {
    std::size_t operator()(K key) const noexcept {
        // SplitMix64 mixing avoids clustering for sequential vertex IDs.
        std::uint64_t x = static_cast<std::uint64_t>(key);
        x += 0x9e3779b97f4a7c15ULL;
        x = (x ^ (x >> 30U)) * 0xbf58476d1ce4e5b9ULL;
        x = (x ^ (x >> 27U)) * 0x94d049bb133111ebULL;
        x = x ^ (x >> 31U);
        return static_cast<std::size_t>(x);
    }
};

std::size_t fnv1aHashString(const std::string& key) noexcept;

template <>
struct DefaultHash<std::string, void> {
    std::size_t operator()(const std::string& key) const noexcept {
        return fnv1aHashString(key);
    }
};

/**
 * Open-addressed hash table using linear probing and tombstone deletion.
 *
 * Probe sequence: h(k, i) = (hash(k) + i) mod capacity, where capacity is a power of two.
 * Because step size 1 is coprime to any power-of-two capacity, every slot is reachable.
 */
template <typename K, typename V, typename Hash = DefaultHash<K>>
class HashTable {
public:
    explicit HashTable(std::size_t initial_capacity = 16,
                       double max_load_factor = 0.70,
                       Hash hasher = Hash{})
        : capacity_(normalizeCapacity(initial_capacity)),
          max_load_factor_(validateLoadFactor(max_load_factor)),
          hasher_(std::move(hasher)) {
        slots_ = new Slot[capacity_];
    }

    ~HashTable() {
        destroyAllEntries();
        delete[] slots_;
    }

    HashTable(const HashTable& other)
        : capacity_(other.capacity_),
          size_(0),
          tombstone_count_(0),
          max_load_factor_(other.max_load_factor_),
          hasher_(other.hasher_) {
        slots_ = new Slot[capacity_];
        for (std::size_t i = 0; i < other.capacity_; ++i) {
            if (other.slots_[i].state == SlotState::Occupied) {
                const Entry* e = other.slots_[i].entryPtr();
                insert(e->key, e->value);
            }
        }
    }

    HashTable& operator=(const HashTable& other) {
        if (this == &other) {
            return *this;
        }
        HashTable copy(other);
        swap(copy);
        return *this;
    }

    HashTable(HashTable&& other) noexcept
        : slots_(other.slots_),
          capacity_(other.capacity_),
          size_(other.size_),
          tombstone_count_(other.tombstone_count_),
          max_load_factor_(other.max_load_factor_),
          hasher_(std::move(other.hasher_)) {
        other.slots_ = nullptr;
        other.capacity_ = 0;
        other.size_ = 0;
        other.tombstone_count_ = 0;
    }

    HashTable& operator=(HashTable&& other) noexcept {
        if (this == &other) {
            return *this;
        }
        destroyAllEntries();
        delete[] slots_;
        slots_ = other.slots_;
        capacity_ = other.capacity_;
        size_ = other.size_;
        tombstone_count_ = other.tombstone_count_;
        max_load_factor_ = other.max_load_factor_;
        hasher_ = std::move(other.hasher_);

        other.slots_ = nullptr;
        other.capacity_ = 0;
        other.size_ = 0;
        other.tombstone_count_ = 0;
        return *this;
    }

    void swap(HashTable& other) noexcept {
        std::swap(slots_, other.slots_);
        std::swap(capacity_, other.capacity_);
        std::swap(size_, other.size_);
        std::swap(tombstone_count_, other.tombstone_count_);
        std::swap(max_load_factor_, other.max_load_factor_);
        std::swap(hasher_, other.hasher_);
    }

    /**
     * Inserts key -> value, or updates the existing value if key is already present.
     * Returns true if a new entry was inserted, false if an existing key was updated.
     */
    bool insert(const K& key, const V& value) {
        return insertImpl(key, value, true);
    }

    /**
     * Inserts key -> value only if key is not already present.
     * Returns true if inserted, false if key already exists (existing value unchanged).
     */
    bool insertUnique(const K& key, const V& value) {
        return insertImpl(key, value, false);
    }

    [[nodiscard]] V* search(const K& key) noexcept {
        const std::size_t idx = findSlotIndex(key);
        if (idx == kNotFound) {
            return nullptr;
        }
        return &slots_[idx].entryPtr()->value;
    }

    [[nodiscard]] const V* search(const K& key) const noexcept {
        const std::size_t idx = findSlotIndex(key);
        if (idx == kNotFound) {
            return nullptr;
        }
        return &slots_[idx].entryPtr()->value;
    }

    [[nodiscard]] bool contains(const K& key) const noexcept {
        return findSlotIndex(key) != kNotFound;
    }

    /**
     * Deletes key by converting its slot into a Tombstone so linear probe chains stay intact.
     * Returns true if key existed and was removed, false otherwise.
     */
    bool remove(const K& key) noexcept {
        const std::size_t idx = findSlotIndex(key);
        if (idx == kNotFound) {
            return false;
        }
        std::destroy_at(slots_[idx].entryPtr());
        slots_[idx].state = SlotState::Tombstone;
        --size_;
        ++tombstone_count_;
        return true;
    }

    void clear() noexcept {
        destroyAllEntries();
        for (std::size_t i = 0; i < capacity_; ++i) {
            slots_[i].state = SlotState::Empty;
        }
        size_ = 0;
        tombstone_count_ = 0;
    }

    void rehash(std::size_t requested_capacity) {
        std::size_t target_cap = normalizeCapacity(requested_capacity);
        while (static_cast<double>(size_ + 1) > static_cast<double>(target_cap) * max_load_factor_) {
            target_cap *= 2;
        }

        Slot* old_slots = slots_;
        const std::size_t old_cap = capacity_;

        slots_ = new Slot[target_cap];
        capacity_ = target_cap;
        size_ = 0;
        tombstone_count_ = 0;

        for (std::size_t i = 0; i < old_cap; ++i) {
            if (old_slots[i].state == SlotState::Occupied) {
                Entry* e = old_slots[i].entryPtr();
                insertNoRehash(std::move(e->key), std::move(e->value));
                std::destroy_at(e);
            }
        }
        delete[] old_slots;
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    [[nodiscard]] std::size_t tombstoneCount() const noexcept { return tombstone_count_; }
    [[nodiscard]] std::size_t capacity() const noexcept { return capacity_; }
    [[nodiscard]] bool empty() const noexcept { return size_ == 0; }

    [[nodiscard]] double loadFactor() const noexcept {
        return capacity_ == 0 ? 0.0 : static_cast<double>(size_) / static_cast<double>(capacity_);
    }

    /**
     * Includes tombstones, because tombstones lengthen linear probe chains until rehash.
     */
    [[nodiscard]] double effectiveLoadFactor() const noexcept {
        return capacity_ == 0
                   ? 0.0
                   : static_cast<double>(size_ + tombstone_count_) / static_cast<double>(capacity_);
    }

    [[nodiscard]] double maxLoadFactor() const noexcept { return max_load_factor_; }

private:
    enum class SlotState : std::uint8_t {
        Empty,
        Occupied,
        Tombstone
    };

    struct Entry {
        K key;
        V value;
    };

    struct Slot {
        SlotState state = SlotState::Empty;
        alignas(Entry) std::byte storage[sizeof(Entry)];

        Entry* entryPtr() noexcept {
            return std::launder(reinterpret_cast<Entry*>(storage));
        }

        const Entry* entryPtr() const noexcept {
            return std::launder(reinterpret_cast<const Entry*>(storage));
        }
    };

    static constexpr std::size_t kNotFound = static_cast<std::size_t>(-1);
    static constexpr std::size_t kMinCapacity = 8;

    static std::size_t normalizeCapacity(std::size_t requested) noexcept {
        std::size_t cap = kMinCapacity;
        while (cap < requested) {
            cap *= 2;
        }
        return cap;
    }

    static double validateLoadFactor(double factor) {
        if (factor <= 0.1 || factor > 0.95) {
            throw std::invalid_argument("HashTable max_load_factor must be in (0.1, 0.95]");
        }
        return factor;
    }

    void destroyAllEntries() noexcept {
        if (slots_ == nullptr) {
            return;
        }
        for (std::size_t i = 0; i < capacity_; ++i) {
            if (slots_[i].state == SlotState::Occupied) {
                std::destroy_at(slots_[i].entryPtr());
                slots_[i].state = SlotState::Empty;
            }
        }
    }

    void maybeRehashBeforeInsert() {
        if (capacity_ == 0) {
            slots_ = new Slot[kMinCapacity];
            capacity_ = kMinCapacity;
            return;
        }
        const double projected =
            static_cast<double>(size_ + tombstone_count_ + 1) / static_cast<double>(capacity_);
        if (projected <= max_load_factor_) {
            return;
        }
        // Grow only if live entries approach capacity; otherwise rehash in-place to purge tombstones.
        const double live_projected =
            static_cast<double>(size_ + 1) / static_cast<double>(capacity_);
        if (live_projected > max_load_factor_ * 0.75) {
            rehash(capacity_ * 2);
        } else {
            rehash(capacity_);
        }
    }

    bool insertImpl(const K& key, const V& value, bool overwrite_existing) {
        maybeRehashBeforeInsert();

        const std::size_t mask = capacity_ - 1;
        const std::size_t start = hasher_(key) & mask;
        std::size_t first_tombstone = kNotFound;

        for (std::size_t step = 0; step < capacity_; ++step) {
            const std::size_t idx = (start + step) & mask;
            Slot& slot = slots_[idx];

            if (slot.state == SlotState::Occupied) {
                if (slot.entryPtr()->key == key) {
                    if (overwrite_existing) {
                        slot.entryPtr()->value = value;
                    }
                    return false;
                }
            } else if (slot.state == SlotState::Tombstone) {
                if (first_tombstone == kNotFound) {
                    first_tombstone = idx;
                }
            } else {
                const std::size_t target = (first_tombstone != kNotFound) ? first_tombstone : idx;
                if (target == first_tombstone) {
                    --tombstone_count_;
                }
                std::construct_at(slots_[target].entryPtr(), Entry{key, value});
                slots_[target].state = SlotState::Occupied;
                ++size_;
                return true;
            }
        }

        // Probe wrapped all slots without finding Empty (possible only if table was full of tombstones).
        if (first_tombstone != kNotFound) {
            --tombstone_count_;
            std::construct_at(slots_[first_tombstone].entryPtr(), Entry{key, value});
            slots_[first_tombstone].state = SlotState::Occupied;
            ++size_;
            return true;
        }

        rehash(capacity_ * 2);
        return insertImpl(key, value, overwrite_existing);
    }

    void insertNoRehash(K&& key, V&& value) {
        const std::size_t mask = capacity_ - 1;
        const std::size_t start = hasher_(key) & mask;
        for (std::size_t step = 0; step < capacity_; ++step) {
            const std::size_t idx = (start + step) & mask;
            if (slots_[idx].state == SlotState::Empty) {
                std::construct_at(slots_[idx].entryPtr(), Entry{std::move(key), std::move(value)});
                slots_[idx].state = SlotState::Occupied;
                ++size_;
                return;
            }
        }
    }

    [[nodiscard]] std::size_t findSlotIndex(const K& key) const noexcept {
        if (capacity_ == 0 || size_ == 0) {
            return kNotFound;
        }
        const std::size_t mask = capacity_ - 1;
        const std::size_t start = hasher_(key) & mask;

        for (std::size_t step = 0; step < capacity_; ++step) {
            const std::size_t idx = (start + step) & mask;
            const Slot& slot = slots_[idx];
            if (slot.state == SlotState::Empty) {
                return kNotFound;
            }
            if (slot.state == SlotState::Occupied && slot.entryPtr()->key == key) {
                return idx;
            }
        }
        return kNotFound;
    }

    Slot* slots_ = nullptr;
    std::size_t capacity_ = 0;
    std::size_t size_ = 0;
    std::size_t tombstone_count_ = 0;
    double max_load_factor_ = 0.70;
    Hash hasher_{};
};

} // namespace crowdflow::dsa
