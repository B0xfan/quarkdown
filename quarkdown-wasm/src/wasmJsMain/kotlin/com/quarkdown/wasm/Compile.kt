package com.quarkdown.wasm

import com.quarkdown.core.context.MutableContext
import com.quarkdown.core.filesystem.VirtualFileSystem
import com.quarkdown.core.flavor.quarkdown.QuarkdownFlavor
import com.quarkdown.core.pipeline.Pipeline
import com.quarkdown.core.pipeline.PipelineHooks
import com.quarkdown.core.pipeline.PipelineOptions
import com.quarkdown.rendering.html.extension.html
import com.quarkdown.stdlib.Stdlib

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
            MutableContext(QuarkdownFlavor),
            PipelineOptions(fileSystem = VirtualFileSystem(), enableMediaStorage = false),
            libraries = setOf(Stdlib.library),
            renderer = { factory, ctx -> factory.html(ctx) },
            hooks = PipelineHooks(afterRendering = { body = it.toString() }),
        )
    pipeline.execute(source)
    return body
}
