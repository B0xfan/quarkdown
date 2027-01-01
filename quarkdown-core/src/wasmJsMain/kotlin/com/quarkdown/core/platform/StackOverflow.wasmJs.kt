package com.quarkdown.core.platform

// JS engines report stack exhaustion as a RangeError, caught in Kotlin/Wasm as a JsException.
@OptIn(ExperimentalWasmJsInterop::class)
internal actual fun Throwable.isStackOverflow(): Boolean = this is JsException && isRangeError(thrownValue)

@OptIn(ExperimentalWasmJsInterop::class)
private fun isRangeError(value: JsAny?): Boolean = js("value instanceof RangeError")
