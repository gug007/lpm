package cx.lpm.mobile.core.web

import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

/**
 * Drives one [TerminalWebView]: the screen streams the terminal in through
 * [seed] and [feed], and sends composed messages with [submit] — the hooks the
 * iOS view hands the model. Everything runs on the main thread.
 *
 * Live output is coalesced: bytes accumulate and go to the page as one write
 * per main-loop turn instead of one cross-process `evaluateJavascript` per
 * server message.
 */
class TerminalWebController internal constructor(
    private val postLater: (millis: Long, () -> Unit) -> Unit = mainPostLater,
    private val post: (() -> Unit) -> Unit
) {
    constructor() : this(post = mainPost)

    internal var callbacks = TerminalCallbacks()
    internal var textExtent: TextExtent? = null

    /** Bumped when the page is lost, so the view builds a fresh WebView. */
    internal var generation by mutableIntStateOf(0)
        private set

    private var surface: TerminalSurface? = null
    private var hiddenInsets = Insets(0, 0)
    private var fontSize = TerminalPrefs.DEFAULT_FONT_SIZE
    private var theme = TerminalPrefs.DefaultTheme
    private var ready = false
    private var announcedContent = false

    // The page shows something live rather than a screen kept from before.
    private var drawn = false

    // What was sent before it did: the page had no lpmSubmit yet, and the paste
    // needs the program's bracketed-paste mode, which the seed turns on.
    private val unsent = mutableListOf<Message>()

    // The messages the page, or this before it, still has to deliver.
    private val delivering = mutableListOf<Message>()
    val submitting: Boolean get() = delivering.isNotEmpty()
    private val onDelivered = mutableListOf<() -> Unit>()

    /** Taken before a message is typed, as another page can be typing one in the terminal. */
    var turn = TypingTurn()
    private var savedScreen: String? = null
    private var shownSaved: String? = null

    /** Counts what the page was sent live, for the screen to be kept once that goes quiet. */
    internal var liveTick by mutableIntStateOf(0)
        private set
    private var keptTick = 0

    // When what the page shows was last live, in millis.
    private var lastLive = 0L

    private val feedBuffer = ByteArrayOutputStream()
    private var flushScheduled = false

    // A seed that arrives before the page is ready; only the latest matters since
    // it's a full snapshot of the screen.
    private var pendingSeed: Pair<String, Int>? = null

    // Last size xterm fitted to, and whether this phone owns the terminal, so an
    // ownership handoff can re-drive the PTY to the phone's size.
    private var lastCols = 0
    private var lastRows = 0
    private var wasDriving = false

    // Nobody sees the page any more: it's only up until its messages are in.
    private var left = false

    // The size the PTY has, and the one the page was told to keep to.
    private var ptySize = 0 to 0
    private var followed = 0 to 0

    // What the page last got, so unchanged values skip a cross-process call.
    private var lastAppliedInsets: Insets? = null
    private var lastAppliedFontSize = Int.MIN_VALUE
    private var lastAppliedTheme: TerminalTheme? = null
    private var backgrounded = false

    /** Whether terminal.html has loaded and announced itself. */
    val isReady: Boolean get() = ready

    /** The current match of the last find (-1 for none) and how many there are. */
    var findIndex by mutableIntStateOf(-1)
        private set
    var findCount by mutableIntStateOf(0)
        private set

    /** The last command the shell finished, whose output [lastOutput] gives; empty without one. */
    var lastCommand by mutableStateOf("")
        private set

    /**
     * Find in the scrollback, as the desktop's search bar does: the page marks every
     * match and reports the current one out of how many. [step] is
     * [FindStep.Type] while the query is being typed (stay on a match that still fits).
     */
    fun find(query: String, step: FindStep) {
        surface?.evaluate(TerminalScripts.find(query, step.script))
    }

    fun clearFind() {
        findIndex = -1
        findCount = 0
        surface?.evaluate(TerminalScripts.FIND_CLEAR)
    }

    /**
     * Apply a seed. A resetting seed replays the whole screen, so any output
     * buffered before it is stale — drop it. A non-resetting one is the slice
     * this phone missed while it was away: it belongs after whatever is already
     * buffered, so it goes through the normal feed path.
     */
    fun seed(data: String, reset: Boolean, ptyCols: Int, ptyRows: Int) {
        matchPtySize(ptyCols, ptyRows)
        sized(ptyCols, ptyRows)
        if (!reset) {
            feed(data)
            return
        }
        feedBuffer.reset()
        if (!ready) {
            pendingSeed = data to ptyCols
            return
        }
        evalSeed(data, ptyCols)
    }

    fun feed(data: String) {
        feedBuffer.write(data.toByteArray(Charsets.UTF_8))
        if (!ready || flushScheduled) return
        flushScheduled = true
        post(::flush)
    }

    /**
     * Show the screen kept from before, unless something live is already up. The Mac's
     * seed starts the page over, so nothing of it outlasts the link coming back.
     */
    internal fun showSaved(saved: String?) {
        savedScreen = saved
        if (!ready || drawn || saved == null || saved == shownSaved) return
        shownSaved = saved
        surface?.evaluate(TerminalScripts.showSaved(saved)) { callbacks.onSavedScreenShow() }
    }

    /** Hands over the live screen, as the escape codes that draw it again, when it's news. */
    internal fun keepScreen() {
        val keep = callbacks.onScreen ?: return
        if (!ready || !drawn || liveTick == keptTick) return
        keptTick = liveTick
        val at = lastLive
        surface?.evaluate(TerminalScripts.SNAPSHOT) { keep(TerminalScripts.captured(it), at) }
    }

    /**
     * Submit a composed message via the page's bracketed-paste-aware helper, which
     * holds it while [agent], the CLI the tab runs, is still starting. With [covered],
     * neither a panel open in the terminal nor the shell an agent that [ended] left gets
     * it: [onHeld] is told what held it.
     */
    fun submit(
        text: String,
        agent: String = "",
        covered: Boolean = false,
        ended: Boolean = false,
        onHeld: (String) -> Unit = {}
    ) {
        val message = Message(TerminalScripts.submit(text, agent, covered, ended), onHeld)
        unsent += message
        delivering += message
        sendUnsent()
    }

    private class Message(val script: String, val onHeld: (String) -> Unit)

    private fun submitted(held: String?) {
        if (delivering.size <= unsent.size) return
        val message = delivering.removeAt(0)
        held?.let(message.onHeld)
        if (!submitting) delivered()
    }

    private fun forgetDelivering() {
        delivering.clear()
        delivering += unsent
        if (!submitting) delivered()
    }

    /**
     * Runs [done] once no message is on its way through the page, to close it then. The
     * page types a message, waits for the agent to show it, then presses Enter: closed
     * before that, the message would stay typed in the agent's box.
     */
    internal fun whenDelivered(done: () -> Unit) {
        if (!submitting) return done()
        if (onDelivered.isEmpty()) postLater(DELIVERY_LIMIT_MS, ::delivered)
        onDelivered += done
    }

    private fun delivered() {
        val done = onDelivered.toList()
        onDelivered.clear()
        done.forEach { it() }
        turn.end()
    }

    /** Nobody sees the page from here on: [done] runs once it can close. */
    fun leave(done: () -> Unit) {
        if (submitting) {
            left = true
            drivesSizeChanged(false)
        }
        whenDelivered(done)
    }

    fun sendUnsent() {
        if (unsent.isEmpty() || !ready || !drawn || !turn.take()) return
        unsent.forEach { surface?.evaluate(it.script) }
        unsent.clear()
    }

    /**
     * The last [lines] of the terminal buffer as text, for the composer's
     * "@ terminal output" mention; "" if the page isn't up.
     */
    suspend fun capture(lines: Int): String = read(TerminalScripts.capture(lines))

    /** [lastCommand] and all of its output still kept; "" without one. */
    suspend fun lastOutput(): String = read(TerminalScripts.LAST_OUTPUT)

    private suspend fun read(script: String): String = suspendCancellableCoroutine { continuation ->
        val surface = surface
        if (surface == null) {
            continuation.resume("")
        } else {
            surface.evaluate(script) {
                continuation.resume(TerminalScripts.captured(it))
            }
        }
    }

    /** Focus the terminal's input and raise the keyboard, as a tap on the terminal does. */
    fun focus() {
        surface?.focusInput()
    }

    /** Take focus off the terminal's input, closing the keyboard; a tap brings it back. */
    fun hideKeyboard() {
        surface?.blurInput()
    }

    internal fun attach(surface: TerminalSurface) {
        this.surface = surface
        surface.setBackground(theme)
    }

    internal fun detach(surface: TerminalSurface) {
        if (this.surface !== surface) return
        this.surface = null
        ready = false
    }

    /** Lets [surface] go once no message is on its way through it; a lost one has none. */
    internal fun release(surface: TerminalSurface, close: () -> Unit) {
        if (this.surface !== surface) return close()
        whenDelivered {
            detach(surface)
            close()
        }
    }

    /**
     * The renderer is gone and the WebView with it. Forget what the page had,
     * build a new one and ask for a fresh seed, which lands once it is ready.
     */
    internal fun pageLost() {
        surface = null
        ready = false
        drawn = false
        // Nothing builds another page for a screen that was left.
        if (left) unsent.clear()
        forgetDelivering()
        shownSaved = null
        lastCommand = ""
        feedBuffer.reset()
        pendingSeed = null
        lastAppliedInsets = null
        lastAppliedFontSize = Int.MIN_VALUE
        lastAppliedTheme = null
        generation++
        if (!left) callbacks.onPageRestart()
    }

    internal fun background() {
        backgrounded = true
        surface?.pause()
    }

    /**
     * Back on screen after the app was in the background: the WebGL glyph atlas
     * may have been reclaimed (glyphs come out blank) and output may have been
     * missed while the link was down. Rebuild the renderer and ask for the slice.
     */
    internal fun foreground() {
        surface?.resume()
        if (!backgrounded) return
        backgrounded = false
        callbacks.onRevive()
        if (ready) surface?.evaluate(TerminalScripts.REVIVE)
    }

    /**
     * Once this view sizes the PTY again (this phone gained ownership, or the terminal is
     * drawn here again back from the chat), resend the last fitted size so the PTY resizes
     * to it: resizes are dropped meanwhile, and neither fires a fresh size from the page.
     */
    internal fun drivesSizeChanged(drives: Boolean) {
        val gained = drives && !wasDriving
        // The page stays live under what covers it now: a keyboard left open would
        // type into it unseen.
        if (wasDriving && !drives) surface?.dropInput()
        wasDriving = drives
        follow()
        if (!gained || lastCols <= 0 || lastRows <= 0) return
        ptySize = lastCols to lastRows
        callbacks.onResize(lastCols, lastRows)
    }

    fun sized(cols: Int, rows: Int) {
        ptySize = cols to rows
        follow()
    }

    /** Has the page keep the PTY's size while this view doesn't drive it. */
    private fun follow() {
        val size = if (wasDriving) 0 to 0 else ptySize
        if (!ready || size == followed) return
        followed = size
        surface?.evaluate(TerminalScripts.follow(size.first, size.second))
    }

    internal fun applyHiddenInsets(top: Int, bottom: Int) {
        hiddenInsets = Insets(top, bottom)
        if (!ready || hiddenInsets == lastAppliedInsets) return
        lastAppliedInsets = hiddenInsets
        surface?.evaluate(TerminalScripts.setInsets(top, bottom))
    }

    internal fun applyFontSize(px: Int) {
        fontSize = px
        if (!ready || px == lastAppliedFontSize) return
        lastAppliedFontSize = px
        surface?.evaluate(TerminalScripts.setFontSize(px))
    }

    /** The page's colors and the WebView's own ground, so the surface behind it matches too. */
    internal fun applyTheme(theme: TerminalTheme) {
        this.theme = theme
        surface?.setBackground(theme)
        if (!ready || theme == lastAppliedTheme) return
        lastAppliedTheme = theme
        surface?.evaluate(TerminalScripts.setTheme(theme))
    }

    internal fun onMessage(message: PageMessage) {
        when (message.name) {
            "input" -> message.string?.let(callbacks.onInput)

            "enter" -> message.boolean("again")?.let(callbacks.onEnter)

            "resize" -> {
                val cols = message.int("cols") ?: return
                val rows = message.int("rows") ?: return
                lastCols = cols
                lastRows = rows
                if (wasDriving) ptySize = cols to rows
                if (!left) callbacks.onResize(cols, rows)
            }

            "openPath" -> {
                val paths = message.strings("paths")?.takeIf { it.isNotEmpty() } ?: return
                callbacks.onOpenPath(paths, message.int("line") ?: 0)
            }

            "extent" -> {
                val bottom = message.double("bottom") ?: return
                textExtent?.bottom = bottom.dp
                textExtent?.fillsOnGrow = message.boolean("fills") ?: true
            }

            // The text comes from whatever the terminal printed: open web links only.
            "openURL" -> message.string?.takeIf(::isWebLink)?.let(callbacks.onOpenUrl)

            "submitted" -> submitted(message.string("held"))

            "ready" -> onReady()

            "find" -> {
                findIndex = message.int("index") ?: -1
                findCount = message.int("count") ?: 0
            }

            "lastCommand" -> lastCommand = message.string.orEmpty()

            "selection" -> TerminalSelection.from(message)?.let(callbacks.onSelection)
        }
    }

    private fun onReady() {
        ready = true
        applyHiddenInsets(hiddenInsets.top, hiddenInsets.bottom)
        // Font and theme before the seed, so the first paint uses them.
        applyFontSize(fontSize)
        applyTheme(theme)
        followed = 0 to 0
        follow()
        // Seed first (full snapshot), then any output that arrived after it. No
        // auto-focus: opening a terminal shouldn't raise the keyboard.
        pendingSeed?.let { (data, cols) ->
            pendingSeed = null
            evalSeed(data, cols)
        }
        flush()
        showSaved(savedScreen)
    }

    /**
     * A seed carries the PTY's size, which can still be another surface's: a
     * resize sent while the link was down is dropped, and the desktop resizes the
     * PTY while the phone is away. xterm only reports a size when its own fit
     * changes, so re-send ours.
     */
    private fun matchPtySize(cols: Int, rows: Int) {
        if (left || lastCols <= 0 || lastRows <= 0 || (cols == lastCols && rows == lastRows)) return
        callbacks.onResize(lastCols, lastRows)
    }

    private fun flush() {
        flushScheduled = false
        if (!ready || feedBuffer.size() == 0) return
        val bytes = feedBuffer.toByteArray()
        feedBuffer.reset()
        surface?.evaluate(TerminalScripts.feed(bytes))
        noteLive()
        announceContent()
        sendUnsent()
    }

    private fun evalSeed(data: String, cols: Int) {
        surface?.evaluate(TerminalScripts.seed(data, cols))
        noteLive()
        announceContent()
        sendUnsent()
    }

    private fun noteLive() {
        drawn = true
        lastLive = System.currentTimeMillis()
        liveTick++
    }

    private fun announceContent() {
        if (announcedContent) return
        announcedContent = true
        callbacks.onFirstContent()
    }

    private data class Insets(val top: Int, val bottom: Int)

    private companion object {
        val mainHandler by lazy { Handler(Looper.getMainLooper()) }
        val mainPost: (() -> Unit) -> Unit = { mainHandler.post(it) }
        val mainPostLater: (Long, () -> Unit) -> Unit = { millis, run ->
            mainHandler.postDelayed(run, millis)
        }

        // As long as the page itself holds a message for an agent that is starting and
        // then loading (submit.js).
        const val DELIVERY_LIMIT_MS = 75_000L

        val webSchemes = setOf("http", "https")

        fun isWebLink(url: String): Boolean = url.substringBefore(':', "").lowercase() in webSchemes
    }
}

/** A page's turn to type into its terminal: [take] says whether it has it, [end] gives it up. */
class TypingTurn(internal val take: () -> Boolean = { true }, internal val end: () -> Unit = {})

/** How a find moves: while typing, or to the next or previous match. */
enum class FindStep(internal val script: String) { Type("type"), Next("next"), Prev("prev") }

/** What the page reports, routed to the screen. */
internal class TerminalCallbacks(
    val onInput: (String) -> Unit = {},
    val onEnter: (again: Boolean) -> Unit = {},
    val onResize: (cols: Int, rows: Int) -> Unit = { _, _ -> },
    val onFirstContent: () -> Unit = {},
    val onSavedScreenShow: () -> Unit = {},
    val onScreen: ((text: String, at: Long) -> Unit)? = null,
    val onOpenPath: (paths: List<String>, line: Int) -> Unit = { _, _ -> },
    val onOpenUrl: (String) -> Unit = {},
    val onRevive: () -> Unit = {},
    val onPageRestart: () -> Unit = {},
    val onSelection: (TerminalSelection) -> Unit = {}
)
