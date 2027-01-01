package com.quarkdown.wasm

import com.quarkdown.core.context.MutableContext
import com.quarkdown.core.context.options.MutableContextOptions
import com.quarkdown.core.document.DocumentType
import com.quarkdown.core.document.layout.page.PageFormatInfo
import com.quarkdown.core.document.layout.page.PageOrientation
import com.quarkdown.core.document.layout.page.PageSizeFormat
import com.quarkdown.core.filesystem.VirtualFileSystem
import com.quarkdown.core.flavor.quarkdown.QuarkdownFlavor
import com.quarkdown.core.pipeline.Pipeline
import com.quarkdown.core.pipeline.PipelineHooks
import com.quarkdown.core.pipeline.PipelineOptions
import com.quarkdown.core.pipeline.guard.DepthGuard
import com.quarkdown.rendering.html.extension.html
import com.quarkdown.rendering.html.post.HtmlOnlyPostRenderer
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
fun compile(source: String): String = run(source, pageTemplate = false, forcedType = "", pageSize = "")

/**
 * Compiles Quarkdown source to a full HTML page (the same template the CLI writes), entirely in memory.
 * Scripts and the theme are linked by relative path (script/, theme/, lib/); the caller supplies them.
 * [forcedType] (plain, paged, slides, docs) overrides the document's own type; empty keeps it, defaulting to paged.
 * [pageSize] (e.g. A5, A4, LETTER) adds a page size that overrides the document's; empty keeps the document's.
 */
@OptIn(ExperimentalJsExport::class)
@JsExport
fun compilePage(
    source: String,
    forcedType: String,
    pageSize: String,
): String = run(source, pageTemplate = true, forcedType = forcedType, pageSize = pageSize)

private fun run(
    source: String,
    pageTemplate: Boolean,
    forcedType: String,
    pageSize: String,
): String {
    var body = ""
    val context = MutableContext(QuarkdownFlavor, options = MutableContextOptions(functionCallGuard = DepthGuard(MAX_CALL_DEPTH)))
    val type = forcedType.takeIf { it.isNotEmpty() }?.let { DocumentType.valueOf(it.uppercase()) }
    if (pageTemplate) context.documentInfo = context.documentInfo.copy(type = type ?: DocumentType.PAGED)
    val pipeline =
        Pipeline(
            context,
            PipelineOptions(fileSystem = VirtualFileSystem(), enableMediaStorage = false),
            libraries = setOf(Stdlib.library),
            renderer = { factory, ctx -> factory.html(ctx) },
            hooks = PipelineHooks(afterRendering = { body = it.toString() }),
        )
    pipeline.execute(source)
    if (!pageTemplate) return body

    // Overrides from the caller win over what the document declared.
    type?.let { context.documentInfo = context.documentInfo.copy(type = it) }
    if (pageSize.isNotEmpty()) {
        val bounds = PageSizeFormat.valueOf(pageSize.uppercase()).getBounds(PageOrientation.PORTRAIT)
        val layout = context.documentInfo.layout
        context.documentInfo =
            context.documentInfo.copy(
                layout = layout.copy(pageFormats = layout.pageFormats + PageFormatInfo(pageWidth = bounds.width, pageHeight = bounds.height)),
            )
    }
    return HtmlOnlyPostRenderer(context, relativePathToRoot = ".").wrap(body).toString()
}
