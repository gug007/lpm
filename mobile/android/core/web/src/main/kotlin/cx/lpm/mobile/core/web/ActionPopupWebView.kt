package cx.lpm.mobile.core.web

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.util.Log
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * An action popup's page (iOS `ActionPopupWebView`): the Mac's HTML loaded with no
 * base URL, or under [ActionPageFiles.BASE] when it has [files] beside it on the Mac
 * (read through [fileReader]), `bootstrap.js` run before its own scripts, and nothing
 * more. The page can't navigate away: a tapped web link opens outside the app,
 * anything else is dropped. Its one way to the app is `lpmAndroid.postMessage`, for
 * `lpm.run` and `lpm.refresh` from the page itself (not a frame inside it), and
 * [onMessage]'s reply goes back through `window.__lpmReply`. A refresh that keeps the
 * page ([pushes] changes, not [page]) hands its new values to `window.__lpmPush`
 * without reloading it. A mini app's page, one with a [name], also tells what goes wrong
 * on it (`page-errors.js`) to [onErrors], and forgets it as [clears] changes. [find]
 * searches it. A renderer
 * that dies reports [onFailure] and is never touched again.
 *
 * @param payload what `window.lpm` starts with, as JSON.
 * @param push the values the last refresh brought, as JSON.
 * @param onMessage what the page posted, as JSON, and where the reply's JSON goes.
 */
@Composable
fun ActionPopupWebView(
    html: String,
    files: String?,
    fileReader: PageFileReader?,
    payload: String,
    push: String,
    page: Int,
    pushes: Int,
    onFailure: () -> Unit,
    modifier: Modifier = Modifier,
    name: String? = null,
    clears: Int = 0,
    onErrors: (String) -> Unit = {},
    find: PageFindController? = null,
    onMessage: ((message: String, reply: (String) -> Unit) -> Unit)? = null
) {
    val host = remember { PopupHost() }
    val scope = rememberCoroutineScope()
    val pageFiles = remember { ActionPageFiles(scope) }
    val uriHandler = LocalUriHandler.current
    val failure by rememberUpdatedState(onFailure)
    val message by rememberUpdatedState(onMessage)
    val errors by rememberUpdatedState(onErrors)
    AndroidView(
        factory = { context ->
            WebView(context).apply {
                applyLpmSettings()
                // Played as on the desktop: a sound the page loaded after a tap plays then.
                settings.mediaPlaybackRequiresUserGesture = false
                setBackgroundColor(Color.TRANSPARENT)
                webViewClient = PopupWebClient(
                    openInBrowser = { url -> uriHandler.openInBrowser(url) },
                    onGone = {
                        host.dead = true
                        find?.detach()
                        failure()
                    },
                    intercept = pageFiles::intercept,
                    onLoaded = { find?.again() }
                )
                find?.attach(this)
                if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                    WebViewCompat.addWebMessageListener(this, PAGE_BRIDGE, setOf("*")) {
                            web,
                            posted,
                            _,
                            mainFrame,
                            _
                        ->
                        val data = posted.data
                        if (!mainFrame || data == null || host.dead) return@addWebMessageListener
                        if (ActionPopupPage.isErrorReport(data)) {
                            errors(data)
                            return@addWebMessageListener
                        }
                        val page = host.page
                        message?.invoke(data) { reply ->
                            if (!host.dead && host.page == page) {
                                web.evaluateJavascript(
                                    "window.__lpmReply && window.__lpmReply($reply);",
                                    null
                                )
                            }
                        }
                    }
                }
            }
        },
        modifier = modifier,
        onRelease = { web ->
            host.dead = true
            find?.detach()
            pageFiles.cancelAll()
            web.stopLoading()
            web.destroy()
        },
        update = { web ->
            if (host.dead) return@AndroidView
            pageFiles.reader = fileReader
            pageFiles.token = files
            if (host.page != page) {
                host.page = page
                host.pushes = pushes
                host.clears = clears
                val base = files?.let { ActionPageFiles.BASE }
                val script = ActionPopupPage.bootstrap(
                    ActionPopupPage.template(web.context),
                    payload
                )
                web.loadDataWithBaseURL(
                    base,
                    if (name == null) {
                        ActionPopupPage.withScript(html, script)
                    } else {
                        ActionPopupPage.withScripts(
                            page = html,
                            script = script,
                            errors = ActionPopupPage.errorsTemplate(web.context),
                            name = name,
                            base = base.orEmpty()
                        )
                    },
                    "text/html",
                    "utf-8",
                    null
                )
                return@AndroidView
            }
            if (host.pushes != pushes) {
                host.pushes = pushes
                web.evaluateJavascript("window.__lpmPush && window.__lpmPush($push);") {
                    if (!host.dead) find?.again()
                }
            }
            if (host.clears != clears) {
                host.clears = clears
                web.evaluateJavascript(ActionPopupPage.CLEAR_ERRORS, null)
            }
        }
    )
}

/** What the web view last loaded, and whether its renderer is gone. */
private class PopupHost {
    var page = -1
    var pushes = 0
    var clears = 0
    var dead = false
}

/**
 * Keeps a popup on its first load: a tapped web link opens in the browser, a frame
 * inside the page may load what a page can, and every other navigation is dropped.
 * The page's own files come through [intercept].
 */
// onRenderProcessGone is implemented below; the detector reads Kotlin's
// supertype constructor call as a bare WebViewClient.
@SuppressLint("MissingOnRenderProcessGone")
internal class PopupWebClient(
    private val openInBrowser: (String) -> Unit,
    private val onGone: () -> Unit,
    private val intercept: (Uri) -> WebResourceResponse? = { null },
    private val onLoaded: () -> Unit = {}
) : WebViewClient() {
    override fun onPageFinished(view: WebView, url: String?) = onLoaded()

    override fun shouldInterceptRequest(
        view: WebView,
        request: WebResourceRequest
    ): WebResourceResponse? = intercept(request.url)

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url
        val navigation = popupNavigation(
            url.scheme,
            request.isForMainFrame,
            request.hasGesture(),
            ownFile = ActionPageFiles.isPageOrigin(url)
        )
        return when (navigation) {
            PopupNavigation.Allow -> false

            PopupNavigation.OpenOutside -> {
                openInBrowser(url.toString())
                true
            }

            PopupNavigation.Drop -> true
        }
    }

    /**
     * The renderer died. Returning true keeps the app alive; the WebView itself is
     * dead, and the sheet shows an error in its place.
     */
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        Log.w(WEB_LOG_TAG, "Popup renderer gone (crashed: ${detail.didCrash()})")
        onGone()
        return true
    }
}

/** What a popup does with a navigation it didn't start itself. */
internal enum class PopupNavigation { Allow, OpenOutside, Drop }

/**
 * A tapped web link opens outside the app, unless it's to one of the page's own files
 * ([ownFile]), which no browser can load; a frame inside the page may load a web,
 * `about:`, `data:` or `blob:` URL; anything else, and any other move of the page
 * itself, is dropped.
 */
internal fun popupNavigation(
    scheme: String?,
    mainFrame: Boolean,
    tapped: Boolean,
    ownFile: Boolean = false
): PopupNavigation {
    val s = scheme?.lowercase()
    val web = s == "http" || s == "https"
    return when {
        tapped -> if (web && !ownFile) PopupNavigation.OpenOutside else PopupNavigation.Drop
        mainFrame -> PopupNavigation.Drop
        web || s in FRAME_SCHEMES -> PopupNavigation.Allow
        else -> PopupNavigation.Drop
    }
}

private val FRAME_SCHEMES = setOf("about", "data", "blob")

/** The object `bootstrap.js` posts to. */
private const val PAGE_BRIDGE = "lpmAndroid"
