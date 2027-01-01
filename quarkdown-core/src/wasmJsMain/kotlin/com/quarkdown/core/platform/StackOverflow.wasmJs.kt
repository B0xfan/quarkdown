package com.quarkdown.core.platform

// A Wasm stack overflow cannot be caught from Kotlin (checked in CI, 2027-01-01); the web entry point caps call depth instead.
internal actual fun Throwable.isStackOverflow(): Boolean = false
