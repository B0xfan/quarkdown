package com.quarkdown.wasm

import com.quarkdown.core.context.MutableContext
import com.quarkdown.core.context.options.MutableContextOptions
import com.quarkdown.core.filesystem.VirtualFileSystem
import com.quarkdown.core.flavor.quarkdown.QuarkdownFlavor
import com.quarkdown.core.pipeline.Pipeline
import com.quarkdown.core.pipeline.PipelineHooks
import com.quarkdown.core.pipeline.PipelineOptions
import com.quarkdown.core.pipeline.guard.DepthGuard
import com.quarkdown.rendering.html.extension.html
import com.quarkdown.stdlib.Stdlib

// The JS stack runs out near 160 nested calls in Node (about 80 on a 500 KB stack), far below the default guard of 512,
// and a Wasm stack overflow cannot be caught. Cap the depth so endless recursion becomes an inline error instead.
private const val MAX_CALL_DEPTH = 64

/**
 * Compiles Quarkdown source to HTML, entirely in memory.
 * Returns the rendered document body (before it is wrapped in the full page template).
 */
@OptIn(ExperimentalJsExport::class)
@JsExport
fun compile(source: String): String {
    var body = ""
    val pipeline =
        Pipeline(
            MutableContext(QuarkdownFlavor, options = MutableContextOptions(functionCallGuard = DepthGuard(MAX_CALL_DEPTH))),
            PipelineOptions(fileSystem = VirtualFileSystem(), enableMediaStorage = false),
            libraries = setOf(Stdlib.library),
            renderer = { factory, ctx -> factory.html(ctx) },
            hooks = PipelineHooks(afterRendering = { body = it.toString() }),
        )
    pipeline.execute(source)
    return body
}
