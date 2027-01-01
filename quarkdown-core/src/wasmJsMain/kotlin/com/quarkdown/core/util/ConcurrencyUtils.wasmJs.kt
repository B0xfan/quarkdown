package com.quarkdown.core.util

// WebAssembly runs single-threaded: plain collections are safe here.

actual fun <T, R> List<T>.mapParallel(
    minItems: Int,
    transform: (T) -> R,
): List<R> = map(transform)

actual class ConcurrentCache<K : Any, V : Any> {
    private val map = HashMap<K, V>()

    actual fun getOrPut(
        key: K,
        compute: () -> V,
    ): V = map.getOrPut(key, compute)
}

actual fun <K : Any, V : Any> concurrentMapOf(): MutableMap<K, V> = HashMap()

actual inline fun <R> withLock(
    lock: Any,
    block: () -> R,
): R = block()

actual class ConcurrentQueue<T : Any> {
    private val queue = ArrayDeque<T>()

    actual operator fun plusAssign(element: T) {
        queue.addLast(element)
    }

    actual fun poll(): T? = queue.removeFirstOrNull()

    actual fun clear() = queue.clear()
}
