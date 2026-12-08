package cx.lpm.mobile.core.web

import android.content.Context
import android.webkit.WebView
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import cx.lpm.mobile.core.designsystem.component.DiagramColors
import kotlinx.coroutines.CompletableDeferred

/** The native side of web/diagram/diagram.html, a page nobody sees. */
internal class DiagramPage(context: Context) {
    private val scale = context.resources.displayMetrics.density
    private val loaded = CompletableDeferred<Boolean>()
    private var asked = 0
    private var answer: CompletableDeferred<PageMessage?>? = null
    private val web = WebView(context)

    init {
        web.applyLpmSettings()
        val fallback = web.installBridge(listOf(HANDLER), ::onMessage)
        web.webViewClient = LpmWebClient(
            assets = WebPages.assetLoader(context),
            documentStartFallback = fallback,
            onGone = {
                loaded.complete(false)
                answer?.complete(null)
            },
            onLoaded = { loaded.complete(true) }
        )
        web.layout(0, 0, WIDTH, HEIGHT)
        web.loadUrl(WebPages.DIAGRAM_URL)
    }

    /**
     * Draws [code] in [colors]: the page's answer, which has no `png` when it's no diagram;
     * null when the page failed.
     */
    suspend fun draw(code: String, colors: DiagramColors): PageMessage? {
        if (!loaded.await()) return null
        val id = ++asked
        val answer = CompletableDeferred<PageMessage?>().also { answer = it }
        val named = with(colors) {
            "{bg:'${background.hex}',fg:'${label.hex}',accent:'${accent.hex}'}"
        }
        web.evaluateJavascript(
            "drawDiagram(${JsLiteral.string(code)},$named,$scale)" +
                ".then((d) => ({ ...d, id: $id }), () => ({ id: $id, failed: true }))" +
                ".then((m) => window.webkit.messageHandlers.$HANDLER.postMessage(m))",
            null
        )
        return answer.await()?.takeIf { it.boolean("failed") != true }
    }

    fun destroy() = web.destroy()

    private fun onMessage(message: PageMessage) {
        if (message.int("id") == asked) answer?.complete(message)
    }

    private val Color.hex get() = "#%06x".format(toArgb() and 0xFFFFFF)

    private companion object {
        const val HANDLER = "diagram"
        const val WIDTH = 800
        const val HEIGHT = 600
    }
}
