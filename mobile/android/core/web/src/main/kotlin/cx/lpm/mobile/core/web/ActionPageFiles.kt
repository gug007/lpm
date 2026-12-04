package cx.lpm.mobile.core.web

import android.net.Uri
import android.webkit.MimeTypeMap
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.util.Collections
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.plus
import kotlinx.coroutines.runBlocking

/** Reads a file beside an action's page from the Mac (`fileChunk` with `page`). */
fun interface PageFileReader {
    /** [path] in the folder the Mac lent as [page], opened; null when it can't send it. */
    suspend fun open(page: String, path: String): InputStream?
}

/**
 * An action page's own files (iOS `ActionPageFiles`), fetched from the Mac the way the
 * desktop loads them from beside the page: a page with `files` loads under [BASE], so a
 * relative URL in it (`stories/one.mp3`) comes here, and the Mac reads it from the
 * page's folder. A file the Mac can't send answers 404. The WebView asks from its own
 * request threads; the fetch runs in [scope] (the screen's, on the main thread).
 */
internal class ActionPageFiles(scope: CoroutineScope) {
    // One failed read must not cancel the others.
    private val scope = scope + SupervisorJob(scope.coroutineContext[Job])

    @Volatile var reader: PageFileReader? = null

    /** The latest reply's `files`: a refresh that keeps the page may bring a new one. */
    @Volatile var token: String? = null
    private val fetches: MutableSet<Deferred<InputStream?>> = Collections.synchronizedSet(HashSet())

    fun intercept(url: Uri): WebResourceResponse? {
        if (!isPageOrigin(url)) return null
        val reader = reader
        val token = token ?: return missing()
        if (reader == null) return missing()
        val path = url.path.orEmpty().trimStart('/')
        val fetch = scope.async(start = CoroutineStart.LAZY) { reader.open(token, path) }
        fetches += fetch
        // A cancelled fetch (the view went away) or a failed one both read as missing.
        val stream = try {
            runBlocking { fetch.await() }
        } catch (_: Exception) {
            null
        } finally {
            fetches -= fetch
        }
        return stream?.let { response(path, it) } ?: missing()
    }

    fun cancelAll() {
        synchronized(fetches) {
            fetches.forEach { it.cancel() }
            fetches.clear()
        }
    }

    /** WebView reads text with no charset, from a page that names none, as Latin-1. */
    private fun response(path: String, stream: InputStream): WebResourceResponse {
        val mime = MimeTypeMap.getSingleton()
            .getMimeTypeFromExtension(
                path.substringAfterLast('/').substringAfterLast('.', "").lowercase()
            )
            ?: "application/octet-stream"
        val text = mime.startsWith("text/") || mime.endsWith("/javascript")
        return WebResourceResponse(
            mime,
            if (text) "utf-8" else null,
            200,
            "OK",
            mapOf("Cache-Control" to "no-store"),
            stream
        )
    }

    private fun missing() = WebResourceResponse(
        "text/plain",
        "utf-8",
        404,
        "Not Found",
        mapOf("Cache-Control" to "no-store"),
        ByteArrayInputStream(ByteArray(0))
    )

    companion object {
        private const val HOST = "lpm-page.localhost"

        /** Where a page with files beside it loads from. */
        const val BASE = "https://$HOST/"

        fun isPageOrigin(url: Uri): Boolean =
            url.scheme == "https" && url.host == HOST && url.port == -1
    }
}
