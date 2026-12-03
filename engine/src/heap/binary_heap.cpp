#include "heap/binary_heap.hpp"

namespace crowdflow::dsa {

template class BinaryHeap<int, MinPriority<int>>;
template class BinaryHeap<int, MaxPriority<int>>;
template class BinaryHeap<double, MinPriority<double>>;
template class BinaryHeap<double, MaxPriority<double>>;

} // namespace crowdflow::dsa
