#pragma once

#include <cstddef>
#include <stdexcept>
#include <utility>

namespace crowdflow::dsa {

/**
 * Lightweight RAII contiguous buffer used exclusively for returning value
 * sequences (such as neighbor lists, traversal orders, and shortest paths)
 * without relying on std::vector.
 */
template <typename T>
class DynamicArray {
public:
    DynamicArray() noexcept = default;

    explicit DynamicArray(std::size_t initial_capacity)
        : data_(initial_capacity > 0 ? new T[initial_capacity] : nullptr),
          size_(0),
          capacity_(initial_capacity) {}

    ~DynamicArray() {
        delete[] data_;
    }

    DynamicArray(const DynamicArray& other)
        : data_(other.size_ > 0 ? new T[other.size_] : nullptr),
          size_(other.size_),
          capacity_(other.size_) {
        for (std::size_t i = 0; i < size_; ++i) {
            data_[i] = other.data_[i];
        }
    }

    DynamicArray& operator=(const DynamicArray& other) {
        if (this == &other) {
            return *this;
        }
        DynamicArray copy(other);
        swap(copy);
        return *this;
    }

    DynamicArray(DynamicArray&& other) noexcept
        : data_(other.data_),
          size_(other.size_),
          capacity_(other.capacity_) {
        other.data_ = nullptr;
        other.size_ = 0;
        other.capacity_ = 0;
    }

    DynamicArray& operator=(DynamicArray&& other) noexcept {
        if (this == &other) {
            return *this;
        }
        delete[] data_;
        data_ = other.data_;
        size_ = other.size_;
        capacity_ = other.capacity_;
        other.data_ = nullptr;
        other.size_ = 0;
        other.capacity_ = 0;
        return *this;
    }

    void swap(DynamicArray& other) noexcept {
        std::swap(data_, other.data_);
        std::swap(size_, other.size_);
        std::swap(capacity_, other.capacity_);
    }

    void pushBack(const T& value) {
        ensureCapacity(size_ + 1);
        data_[size_++] = value;
    }

    void pushBack(T&& value) {
        ensureCapacity(size_ + 1);
        data_[size_++] = std::move(value);
    }

    void popBack() {
        if (size_ == 0) {
            throw std::underflow_error("DynamicArray::popBack called on empty array");
        }
        --size_;
    }

    void reverse() noexcept {
        std::size_t left = 0;
        std::size_t right = size_;
        while (left + 1 < right) {
            --right;
            std::swap(data_[left], data_[right]);
            ++left;
        }
    }

    void clear() noexcept {
        size_ = 0;
    }

    [[nodiscard]] T& operator[](std::size_t index) {
        if (index >= size_) {
            throw std::out_of_range("DynamicArray index out of range");
        }
        return data_[index];
    }

    [[nodiscard]] const T& operator[](std::size_t index) const {
        if (index >= size_) {
            throw std::out_of_range("DynamicArray index out of range");
        }
        return data_[index];
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    [[nodiscard]] std::size_t capacity() const noexcept { return capacity_; }
    [[nodiscard]] bool empty() const noexcept { return size_ == 0; }

    [[nodiscard]] T* begin() noexcept { return data_; }
    [[nodiscard]] T* end() noexcept { return data_ + size_; }
    [[nodiscard]] const T* begin() const noexcept { return data_; }
    [[nodiscard]] const T* end() const noexcept { return data_ + size_; }

private:
    void ensureCapacity(std::size_t needed) {
        if (needed <= capacity_) {
            return;
        }
        std::size_t new_cap = capacity_ == 0 ? 8 : capacity_ * 2;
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

    T* data_ = nullptr;
    std::size_t size_ = 0;
    std::size_t capacity_ = 0;
};

} // namespace crowdflow::dsa
