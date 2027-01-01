package com.quarkdown.core.media.fetch

import com.quarkdown.core.media.RemoteMedia

// shortcut: the browser has no blocking download; remote media stays a link. Add an async fetcher if media storage is needed.
actual object DefaultRemoteMediaFetcher : RemoteMediaFetcher {
    actual override fun fetch(media: RemoteMedia): ByteArray =
        throw UnsupportedOperationException("Remote media download is not available in the web build: ${media.url}")
}
