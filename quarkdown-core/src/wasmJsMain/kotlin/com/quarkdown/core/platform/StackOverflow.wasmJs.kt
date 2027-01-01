package com.quarkdown.core.platform

// shortcut: a Wasm stack overflow traps instead of throwing, so it is never caught here; revisit if deep documents crash.
internal actual fun Throwable.isStackOverflow(): Boolean = false
