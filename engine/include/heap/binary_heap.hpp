#pragma once

#include <cstddef>
#include <stdexcept>
#include <utility>

namespace crowdflow::dsa {

/**
 * Priority comparator convention:
 * HasHigherPriority(a, b) returns true iff `a` should sit above `b` in the heap.
 */
template <typename T>
struct MinPriority {
    bool operator()(const T& a, const T& b) const noexcept {
        return a < b;
    }
};

template <typename T>
struct MaxPriority {
    bool operator()(const T& a, const T& b) const noexcept {
        return a > b;
    }
};

/**
 * Array-backed binary heap implemented from scratch without std::priority_queue.
 * Parameterized by comparator so both MinHeap and MaxHeap share one verified core.
 */
template <typename T, typename HasHigherPriority = MinPriority<T>>
class BinaryHeap {
public:
    explicit BinaryHeap(std::size_t initial_capacity = 16,
                        HasHigherPriority comp = HasHigherPriority{})
        : data_(initial_capacity > 0 ? new T[initial_capacity] : nullptr),
          size_(0),
          capacity_(initial_capacity),
          comp_(std::move(comp)) {}

    BinaryHeap(const T* items,
               std::size_t count,
               HasHigherPriority comp = HasHigherPriority{})
        : comp_(std::move(comp)) {
        heapify(items, count);
    }

    ~BinaryHeap() {
        delete[] data_;
    }

    BinaryHeap(const BinaryHeap& other)
        : data_(other.size_ > 0 ? new T[other.size_] : nullptr),
          size_(other.size_),
          capacity_(other.size_),
          comp_(other.comp_) {
        for (std::size_t i = 0; i < size_; ++i) {
            data_[i] = other.data_[i];
        }
    }

    BinaryHeap& operator=(const BinaryHeap& other) {
        if (this == &other) {
            return *this;
        }
        BinaryHeap copy(other);
        swap(copy);
        return *this;
    }

    BinaryHeap(BinaryHeap&& other) noexcept
        : data_(other.data_),
          size_(other.size_),
          capacity_(other.capacity_),
          comp_(std::move(other.comp_)) {
        other.data_ = nullptr;
        other.size_ = 0;
        other.capacity_ = 0;
    }

    BinaryHeap& operator=(BinaryHeap&& other) noexcept {
        if (this == &other) {
            return *this;
        }
        delete[] data_;
        data_ = other.data_;
        size_ = other.size_;
        capacity_ = other.capacity_;
        comp_ = std::move(other.comp_);
        other.data_ = nullptr;
        other.size_ = 0;
        other.capacity_ = 0;
        return *this;
    }

    void swap(BinaryHeap& other) noexcept {
        std::swap(data_, other.data_);
        std::swap(size_, other.size_);
        std::swap(capacity_, other.capacity_);
        std::swap(comp_, other.comp_);
    }

    /**
     * Replaces current heap contents with items[0..count-1] and builds a valid heap
     * in O(count) time using bottom-up Floyd heapify.
     */
    void heapify(const T* items, std::size_t count) {
        if (count > 0 && items == nullptr) {
            throw std::invalid_argument("BinaryHeap::heapify: items pointer is null");
        }
        if (count == 0) {
            size_ = 0;
            return;
        }
        if (count > capacity_) {
            T* next = new T[count];
            delete[] data_;
            data_ = next;
            capacity_ = count;
        }
        for (std::size_t i = 0; i < count; ++i) {
            data_[i] = items[i];
        }
        size_ = count;

        if (size_ <= 1) {
            return;
        }
        std::size_t idx = size_ / 2;
        while (idx > 0) {
            --idx;
            siftDown(idx);
        }
    }

    void insert(const T& value) {
        ensureCapacity(size_ + 1);
        data_[size_] = value;
        siftUp(size_);
        ++size_;
    }

    void insert(T&& value) {
        ensureCapacity(size_ + 1);
        data_[size_] = std::move(value);
        siftUp(size_);
        ++size_;
    }

    [[nodiscard]] const T& peek() const {
        if (empty()) {
            throw std::underflow_error("BinaryHeap::peek: heap is empty");
        }
        return data_[0];
    }

    T extract() {
        if (empty()) {
            throw std::underflow_error("BinaryHeap::extract: heap is empty");
        }
        T top = std::move(data_[0]);
        --size_;
        if (size_ > 0) {
            data_[0] = std::move(data_[size_]);
            siftDown(0);
        }
        return top;
    }

    void clear() noexcept {
        size_ = 0;
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    [[nodiscard]] std::size_t capacity() const noexcept { return capacity_; }
    [[nodiscard]] bool empty() const noexcept { return size_ == 0; }

private:
    void ensureCapacity(std::size_t needed) {
        if (needed <= capacity_) {
            return;
        }
        std::size_t new_cap = capacity_ == 0 ? 16 : capacity_ * 2;
        if (new_cap < needed) {
            new_cap = needed;
        }
        T* next = new T[new_cap];
        for (std::size_t i = 0; i < size_; ++i) {
            next[i] = std::move(data_[i]);
        }
        delete[] data_;
        data_ = next;
        capacity_ = new_cap;
    }

    void siftUp(std::size_t idx) {
        while (idx > 0) {
            const std::size_t parent = (idx - 1) / 2;
            if (!comp_(data_[idx], data_[parent])) {
                break;
            }
            std::swap(data_[idx], data_[parent]);
            idx = parent;
        }
    }

    void siftDown(std::size_t idx) {
        while (true) {
            const std::size_t left = 2 * idx + 1;
            if (left >= size_) {
                break;
            }
            std::size_t best = left;
            const std::size_t right = left + 1;
            if (right < size_ && comp_(data_[right], data_[left])) {
                best = right;
            }
            if (!comp_(data_[best], data_[idx])) {
                break;
            }
            std::swap(data_[idx], data_[best]);
            idx = best;
        }
    }

    T* data_ = nullptr;
    std::size_t size_ = 0;
    std::size_t capacity_ = 0;
    HasHigherPriority comp_{};
};

template <typename T>
using MinHeap = BinaryHeap<T, MinPriority<T>>;

template <typename T>
using MaxHeap = BinaryHeap<T, MaxPriority<T>>;

} // namespace crowdflow::dsa
