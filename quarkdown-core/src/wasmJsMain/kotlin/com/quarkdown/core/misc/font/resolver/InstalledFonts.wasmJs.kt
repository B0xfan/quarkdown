package com.quarkdown.core.misc.font.resolver

// The web build cannot list system fonts; treat every font as not installed.
internal actual val PLATFORM_INSTALLED_FONTS: InstalledFonts = InstalledFonts { false }
