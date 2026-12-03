#include "hash_table/hash_table.hpp"

namespace crowdflow::dsa {

std::size_t fnv1aHashString(const std::string& key) noexcept {
    constexpr std::uint64_t kFnvOffsetBasis = 14695981039346656037ULL;
    constexpr std::uint64_t kFnvPrime = 1099511628211ULL;

    std::uint64_t hash = kFnvOffsetBasis;
    for (unsigned char ch : key) {
        hash ^= static_cast<std::uint64_t>(ch);
        hash *= kFnvPrime;
    }
    return static_cast<std::size_t>(hash);
}

template class HashTable<int, std::size_t>;
template class HashTable<int, int>;
template class HashTable<int, bool>;
template class HashTable<int, double>;
template class HashTable<std::string, int>;

} // namespace crowdflow::dsa
