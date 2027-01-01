package com.quarkdown.core.misc.font.resolver

private val FONT_FILE = Regex("""\.(ttf|otf|woff2?)$""", RegexOption.IGNORE_CASE)

// The web build cannot list system fonts: treat a plain family name as installed and let the browser resolve it.
internal actual val PLATFORM_INSTALLED_FONTS: InstalledFonts =
    InstalledFonts { name -> name.none { it == '/' || it == '\\' || it == ':' } && !FONT_FILE.containsMatchIn(name) }
