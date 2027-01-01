package cx.lpm.mobile.core.web

import android.webkit.WebView
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * Finds text on the page an [ActionPopupWebView] shows, with the WebView's own search,
 * which marks the matches and scrolls to the one it's on. Everything runs on the main
 * thread.
 */
class PageFindController {
    /** Which match it's on, from 0. */
    var index by mutableIntStateOf(0)
        private set
    var count by mutableIntStateOf(0)
        private set

    /** Whether there's a page to search. */
    var ready by mutableStateOf(false)
        private set

    private var page: FindablePage? = null
    private var query = ""

    fun find(text: String) {
        query = text
        if (text.isEmpty()) clear() else page?.findAll(text)
    }

    fun step(forward: Boolean) {
        if (count > 0) page?.findNext(forward)
    }

    fun clear() {
        query = ""
        found(0, 0)
        page?.clear()
    }

    internal fun attach(page: FindablePage) {
        this.page = page
        ready = true
    }

    internal fun detach() {
        page = null
        ready = false
        found(0, 0)
    }

    /** The page loaded or drew new data, so its matches are others. */
    internal fun again() {
        if (query.isNotEmpty()) page?.findAll(query)
    }

    internal fun found(index: Int, count: Int) {
        this.index = index
        this.count = count
    }
}

internal interface FindablePage {
    fun findAll(text: String)
    fun findNext(forward: Boolean)
    fun clear()
}

internal fun PageFindController.attach(web: WebView) {
    web.setFindListener { index, count, done -> if (done) found(index, count) }
    attach(object : FindablePage {
        override fun findAll(text: String) = web.findAllAsync(text)
        override fun findNext(forward: Boolean) = web.findNext(forward)
        override fun clear() = web.clearMatches()
    })
}
