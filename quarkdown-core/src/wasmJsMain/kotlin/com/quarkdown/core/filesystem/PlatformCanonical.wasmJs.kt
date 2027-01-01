package com.quarkdown.core.filesystem

import okio.FileSystem
import okio.Path

// No real disk in the browser: fall back to lexical path handling.
internal actual fun canonicalizeOnPlatform(
    path: Path,
    backend: FileSystem,
): Path? = null
