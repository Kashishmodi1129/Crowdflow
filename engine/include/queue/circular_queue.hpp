#pragma once

#include <cstddef>
#include <stdexcept>
#include <utility>

namespace crowdflow::dsa {

/**
 * Array-based circular FIFO queue with wraparound indexing and optional safe resizing.
 *
 * Designed to model visitor waiting lines at stalls, gates, ticket counters,
 * and security checkpoints without relying on std::queue or std::vector.
 */
template <typename T>
class CircularQueue {
public:
    explicit CircularQueue(std::size_t initial_capacity = 8, bool allow_resize = true)
        : data_(validateCapacity(initial_capacity) ? new T[initial_capacity] : nullptr),
          capacity_(initial_capacity),
          allow_resize_(allow_resize) {}

    ~CircularQueue() {
        delete[] data_;
    }

    CircularQueue(const CircularQueue& other)
        : data_(other.capacity_ > 0 ? new T[other.capacity_] : nullptr),
          capacity_(other.capacity_),
          head_(0),
          tail_(other.size_ % (other.capacity_ > 0 ? other.capacity_ : 1)),
          size_(other.size_),
          allow_resize_(other.allow_resize_) {
        for (std::size_t i = 0; i < size_; ++i) {
            data_[i] = other.data_[(other.head_ + i) % other.capacity_];
        }
    }

    CircularQueue& operator=(const CircularQueue& other) {
        if (this == &other) {
            return *this;
        }
        CircularQueue copy(other);
        swap(copy);
        return *this;
    }

    CircularQueue(CircularQueue&& other) noexcept
        : data_(other.data_),
          capacity_(other.capacity_),
          head_(other.head_),
          tail_(other.tail_),
          size_(other.size_),
          allow_resize_(other.allow_resize_) {
        other.data_ = nullptr;
        other.capacity_ = 0;
        other.head_ = 0;
        other.tail_ = 0;
        other.size_ = 0;
    }

    CircularQueue& operator=(CircularQueue&& other) noexcept {
        if (this == &other) {
            return *this;
        }
        delete[] data_;
        data_ = other.data_;
        capacity_ = other.capacity_;
        head_ = other.head_;
        tail_ = other.tail_;
        size_ = other.size_;
        allow_resize_ = other.allow_resize_;

        other.data_ = nullptr;
        other.capacity_ = 0;
        other.head_ = 0;
        other.tail_ = 0;
        other.size_ = 0;
        return *this;
    }

    void swap(CircularQueue& other) noexcept {
        std::swap(data_, other.data_);
        std::swap(capacity_, other.capacity_);
        std::swap(head_, other.head_);
        std::swap(tail_, other.tail_);
        std::swap(size_, other.size_);
        std::swap(allow_resize_, other.allow_resize_);
    }

    /**
     * Enqueues value at the rear of the queue.
     * If full and allow_resize is true, doubles capacity while preserving FIFO order.
     * If full and allow_resize is false, throws std::overflow_error.
     */
    void enqueue(const T& value) {
        if (full()) {
            if (!allow_resize_) {
                throw std::overflow_error("CircularQueue::enqueue: queue is full");
            }
            resize(capacity_ == 0 ? 8 : capacity_ * 2);
        }
        data_[tail_] = value;
        tail_ = (tail_ + 1) % capacity_;
        ++size_;
    }

    void enqueue(T&& value) {
        if (full()) {
            if (!allow_resize_) {
                throw std::overflow_error("CircularQueue::enqueue: queue is full");
            }
            resize(capacity_ == 0 ? 8 : capacity_ * 2);
        }
        data_[tail_] = std::move(value);
        tail_ = (tail_ + 1) % capacity_;
        ++size_;
    }

    /**
     * Non-throwing enqueue for bounded queues: returns false if full and resize is disabled.
     */
    bool tryEnqueue(const T& value) {
        if (full() && !allow_resize_) {
            return false;
        }
        enqueue(value);
        return true;
    }

    /**
     * Removes and returns the front element.
     * Throws std::underflow_error if empty.
     */
    T dequeue() {
        if (empty()) {
            throw std::underflow_error("CircularQueue::dequeue: queue is empty");
        }
        T value = std::move(data_[head_]);
        head_ = (head_ + 1) % capacity_;
        --size_;
        return value;
    }

    [[nodiscard]] T& front() {
        if (empty()) {
            throw std::underflow_error("CircularQueue::front: queue is empty");
        }
        return data_[head_];
    }

    [[nodiscard]] const T& front() const {
        if (empty()) {
            throw std::underflow_error("CircularQueue::front: queue is empty");
        }
        return data_[head_];
    }

    [[nodiscard]] T& rear() {
        if (empty()) {
            throw std::underflow_error("CircularQueue::rear: queue is empty");
        }
        const std::size_t rear_idx = (tail_ + capacity_ - 1) % capacity_;
        return data_[rear_idx];
    }

    [[nodiscard]] const T& rear() const {
        if (empty()) {
            throw std::underflow_error("CircularQueue::rear: queue is empty");
        }
        const std::size_t rear_idx = (tail_ + capacity_ - 1) % capacity_;
        return data_[rear_idx];
    }

    /**
     * Resizes backing array to new_capacity, unrolling any wraparound into contiguous
     * FIFO order starting at index 0.
     * Throws std::invalid_argument if new_capacity == 0 or new_capacity < size().
     */
    void resize(std::size_t new_capacity) {
        if (new_capacity == 0 || new_capacity < size_) {
            throw std::invalid_argument(
                "CircularQueue::resize: new_capacity must be >= current size and > 0");
        }
        T* next = new T[new_capacity];
        for (std::size_t i = 0; i < size_; ++i) {
            next[i] = std::move(data_[(head_ + i) % capacity_]);
        }
        delete[] data_;
        data_ = next;
        capacity_ = new_capacity;
        head_ = 0;
        tail_ = size_ % capacity_;
    }

    void clear() noexcept {
        head_ = 0;
        tail_ = 0;
        size_ = 0;
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    [[nodiscard]] std::size_t capacity() const noexcept { return capacity_; }
    [[nodiscard]] bool empty() const noexcept { return size_ == 0; }
    [[nodiscard]] bool full() const noexcept { return capacity_ == 0 || size_ == capacity_; }
    [[nodiscard]] bool allowResize() const noexcept { return allow_resize_; }

private:
    static bool validateCapacity(std::size_t cap) {
        if (cap == 0) {
            throw std::invalid_argument("CircularQueue capacity must be greater than zero");
        }
        return true;
    }

    T* data_ = nullptr;
    std::size_t capacity_ = 0;
    std::size_t head_ = 0;
    std::size_t tail_ = 0;
    std::size_t size_ = 0;
    bool allow_resize_ = true;
};

} // namespace crowdflow::dsa
