package cx.lpm.mobile.core.web

import androidx.compose.ui.unit.dp
import java.util.Base64
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TerminalWebControllerTest {
    private val queue = ArrayDeque<() -> Unit>()
    private val surface = FakeSurface()
    private val events = mutableListOf<String>()
    private val later = mutableListOf<() -> Unit>()
    private val controller = TerminalWebController({ _, run -> later += run }) {
        queue.addLast(it)
    }.apply {
        callbacks = TerminalCallbacks(
            onInput = { events += "input:$it" },
            onEnter = { events += "enter:$it" },
            onResize = { cols, rows -> events += "resize:${cols}x$rows" },
            onFirstContent = { events += "firstContent" },
            onOpenPath = { paths, line -> events += "openPath:${paths.joinToString(",")}:$line" },
            onOpenUrl = { events += "openUrl:$it" },
            onRevive = { events += "revive" },
            onPageRestart = { events += "reseed" },
            onSelection = { events += "selection:$it" }
        )
        attach(surface)
    }

    private fun send(name: String, body: String? = null) {
        controller.onMessage(PageMessage(name, body?.let(Json::parseToJsonElement) ?: JsonNull))
    }

    private fun send(name: String, body: JsonElement) =
        controller.onMessage(PageMessage(name, body))

    private fun runQueue() {
        while (queue.isNotEmpty()) queue.removeFirst()()
    }

    private fun decoded(script: String): String {
        val b64 = script.substringAfter("('").substringBefore("'")
        return String(Base64.getDecoder().decode(b64), Charsets.UTF_8)
    }

    @Test
    fun keepsTheLastCommandThePageNamesUntilThePageIsLost() {
        send("ready", "{}")
        send("lastCommand", JsonPrimitive("git status"))
        assertEquals("git status", controller.lastCommand)
        send("lastCommand", JsonPrimitive(""))
        assertEquals("", controller.lastCommand)
        send("lastCommand", JsonPrimitive("npm test"))
        controller.pageLost()
        assertEquals("", controller.lastCommand)
    }

    @Test
    fun findAsksThePageAndKeepsWhatItReports() {
        send("ready", "{}")
        surface.scripts.clear()

        controller.find("dev/store", FindStep.Type)
        controller.find("dev/store", FindStep.Prev)
        val query = surface.scripts[0].substringAfter("('").substringBefore("'")
        assertEquals("dev/store", String(Base64.getDecoder().decode(query), Charsets.UTF_8))
        assertTrue(surface.scripts[0].endsWith(", 'type')"))
        assertTrue(surface.scripts[1].endsWith(", 'prev')"))

        send("find", """{"index":2,"count":5}""")
        assertEquals(2, controller.findIndex)
        assertEquals(5, controller.findCount)

        controller.clearFind()
        assertEquals("window.lpmFindClear()", surface.scripts.last())
        assertEquals(-1, controller.findIndex)
        assertEquals(0, controller.findCount)
    }

    @Test
    fun aKeptScreenShowsOnceAndOnlyUntilSomethingLiveDoes() {
        controller.showSaved("kept")
        assertTrue(surface.scripts.isEmpty())
        send("ready", "{}")
        val shown = surface.scripts.filter { it.startsWith("window.lpmShowSaved") }
        assertEquals(listOf("kept"), shown.map(::decoded))
        // It's no content of the terminal's: a queued prompt isn't sent into it.
        assertTrue(events.isEmpty())

        surface.scripts.clear()
        controller.showSaved("kept")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.showSaved("another")
        assertEquals(listOf("live"), surface.scripts.map(::decoded))
        assertEquals(listOf("firstContent"), events)
    }

    @Test
    fun aLostPageShowsTheKeptScreenAgain() {
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.showSaved("kept")
        controller.pageLost()
        controller.attach(surface)
        surface.scripts.clear()
        send("ready", "{}")
        assertEquals("kept", decoded(surface.scripts.last()))
    }

    @Test
    fun onlyALiveScreenIsKeptAndOnlyOnce() {
        controller.callbacks = TerminalCallbacks(onScreen = { _, _ -> })
        send("ready", "{}")
        controller.showSaved("kept")
        surface.scripts.clear()
        controller.keepScreen()
        assertTrue(surface.scripts.isEmpty())
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        assertEquals(1, controller.liveTick)
        controller.keepScreen()
        assertEquals("window.lpmSnapshot()", surface.scripts.last())
        surface.scripts.clear()
        controller.keepScreen()
        assertTrue(surface.scripts.isEmpty())
    }

    @Test
    fun readyAppliesInsetsFontAndThemeBeforeThePendingSeed() {
        controller.applyHiddenInsets(0, 120)
        controller.applyFontSize(14)
        controller.applyTheme(TerminalTheme.Nord)
        controller.seed("old", reset = true, ptyCols = 0, ptyRows = 0)
        controller.seed("snapshot", reset = true, ptyCols = 0, ptyRows = 0)
        controller.feed(" more")
        assertTrue(surface.scripts.isEmpty())

        send("ready", "{}")

        assertEquals("window.lpmSetInsets(0, 120)", surface.scripts[0])
        assertEquals("window.lpmSetFontSize(14)", surface.scripts[1])
        assertEquals(TerminalScripts.setTheme(TerminalTheme.Nord), surface.scripts[2])
        assertEquals("snapshot", decoded(surface.scripts[3]))
        assertEquals(" more", decoded(surface.scripts[4]))
        assertEquals(5, surface.scripts.size)
        assertTrue(controller.isReady)
        assertEquals(listOf("firstContent"), events)
        assertEquals(TerminalTheme.Nord, surface.ground)
    }

    @Test
    fun outputIsCoalescedIntoOneWritePerTurn() {
        send("ready")
        surface.scripts.clear()
        controller.feed("a")
        controller.feed("é")
        controller.feed("😀\r\n")
        assertTrue(surface.scripts.isEmpty())
        runQueue()
        assertEquals(listOf("aé😀\r\n"), surface.scripts.map(::decoded))
        runQueue()
        assertEquals(1, surface.scripts.size)
    }

    @Test
    fun aResettingSeedDropsBufferedOutputAndAMissedSliceIsFed() {
        send("ready")
        surface.scripts.clear()
        controller.feed("stale")
        controller.seed("screen", reset = true, ptyCols = 0, ptyRows = 0)
        runQueue()
        assertEquals(listOf("window.lpmSeed"), surface.scripts.map { it.substringBefore("(") })
        controller.seed("missed", reset = false, ptyCols = 0, ptyRows = 0)
        runQueue()
        assertEquals("missed", decoded(surface.scripts.last()))
        assertTrue(surface.scripts.last().startsWith("window.lpmFeed("))
    }

    @Test
    fun unchangedValuesAreNotPushedAgain() {
        send("ready")
        surface.scripts.clear()
        controller.applyHiddenInsets(0, 0)
        controller.applyFontSize(TerminalPrefs.DEFAULT_FONT_SIZE)
        controller.applyTheme(TerminalPrefs.DefaultTheme)
        assertTrue(surface.scripts.isEmpty())
        controller.applyHiddenInsets(10, 0)
        controller.applyFontSize(16)
        controller.applyTheme(TerminalTheme.Dracula)
        assertEquals(3, surface.scripts.size)
    }

    @Test
    fun pageMessagesReachTheCallbacks() {
        send("input", JsonPrimitive("ls\r"))
        send("enter", """{"again":true}""")
        send("resize", """{"cols":54,"rows":38}""")
        send("openPath", """{"paths":["app/page.tsx","page.tsx"],"line":42}""")
        send("openPath", """{"paths":["a.ts"]}""")
        send("openPath", """{"paths":[]}""")
        send("openURL", JsonPrimitive("https://lpm.cx/docs"))
        send("openURL", JsonPrimitive("HTTP://example.com"))
        send("openURL", JsonPrimitive("javascript:alert(1)"))
        send("openURL", JsonPrimitive("file:///etc/passwd"))
        send("resize", """{"cols":"54","rows":38}""")
        send("unknown", "{}")
        assertEquals(
            listOf(
                "input:ls\r",
                "enter:true",
                "resize:54x38",
                "openPath:app/page.tsx,page.tsx:42",
                "openPath:a.ts:0",
                "openUrl:https://lpm.cx/docs",
                "openUrl:HTTP://example.com"
            ),
            events
        )
    }

    @Test
    fun aHoldsSelectionReachesTheScreen() {
        send("selection", """{"action":"began"}""")
        send("selection", """{"action":"copy","text":"npm test"}""")
        send("selection", """{"action":"prompt","text":"line 1\nline 2"}""")
        send("selection", """{"action":"find","text":"Error"}""")
        send("selection", """{"action":"copy"}""")
        send("selection", """{"action":"all","text":"x"}""")
        send("selection", JsonPrimitive("copy"))
        assertEquals(
            listOf(
                "selection:Began",
                "selection:Copy(text=npm test)",
                "selection:Prompt(text=line 1\nline 2)",
                "selection:Find(text=Error)"
            ),
            events
        )
    }

    @Test
    fun extentUpdatesTheTextExtent() {
        val extent = TextExtent()
        controller.textExtent = extent
        send("extent", """{"bottom":412.5,"fills":false}""")
        assertEquals(412.5.dp, extent.bottom)
        assertFalse(extent.fillsOnGrow)
        send("extent", """{"bottom":30}""")
        assertEquals(30.dp, extent.bottom)
        assertTrue(extent.fillsOnGrow)
    }

    @Test
    fun drivingTheSizeAgainResendsTheFittedSize() {
        controller.drivesSizeChanged(drives = true)
        assertTrue(events.isEmpty())
        send("resize", """{"cols":54,"rows":38}""")
        events.clear()
        controller.drivesSizeChanged(drives = true)
        controller.drivesSizeChanged(drives = false)
        assertTrue(events.isEmpty())
        controller.drivesSizeChanged(drives = true)
        assertEquals(listOf("resize:54x38"), events)
    }

    @Test
    fun thePageKeepsTheTerminalsSizeUnlessThisPhoneSetsIt() {
        val follows = { surface.scripts.filter { it.startsWith("window.lpmFollow") } }
        controller.seed("x", reset = true, ptyCols = 140, ptyRows = 45)
        send("ready", "{}")
        assertEquals(listOf("window.lpmFollow(140, 45)"), follows())

        controller.sized(120, 45)
        controller.sized(120, 45)
        assertEquals("window.lpmFollow(120, 45)", follows().last())
        assertEquals(2, follows().size)

        controller.drivesSizeChanged(drives = true)
        assertEquals("window.lpmFollow(0, 0)", follows().last())
        controller.sized(54, 38)
        assertEquals(3, follows().size)

        controller.drivesSizeChanged(drives = false)
        assertEquals("window.lpmFollow(54, 38)", follows().last())
    }

    @Test
    fun aRestartedPageIsToldTheSizeAgain() {
        send("ready", "{}")
        controller.sized(140, 45)
        surface.scripts.clear()
        send("ready", "{}")
        assertTrue(surface.scripts.contains("window.lpmFollow(140, 45)"))
    }

    @Test
    fun coveringTheTerminalTakesItsKeyboardAway() {
        controller.drivesSizeChanged(drives = false)
        controller.drivesSizeChanged(drives = true)
        assertTrue(surface.lifecycle.isEmpty())
        controller.drivesSizeChanged(drives = false)
        controller.drivesSizeChanged(drives = false)
        assertEquals(listOf("drop"), surface.lifecycle)
    }

    @Test
    fun aSeedAtAnotherSizeReassertsThePhonesSize() {
        controller.seed("x", reset = true, ptyCols = 80, ptyRows = 24)
        assertTrue(events.isEmpty())
        send("resize", """{"cols":54,"rows":38}""")
        events.clear()
        controller.seed("x", reset = true, ptyCols = 54, ptyRows = 38)
        assertTrue(events.isEmpty())
        controller.seed("x", reset = true, ptyCols = 80, ptyRows = 24)
        assertEquals(listOf("resize:54x38"), events)
    }

    @Test
    fun submitSendsBase64() {
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        surface.scripts.clear()
        controller.submit("fix the \"build\"\nnow", "claude")
        assertEquals("fix the \"build\"\nnow", decoded(surface.scripts.single()))
        assertTrue(surface.scripts.single().startsWith("window.lpmSubmit('"))
        assertTrue(surface.scripts.single().endsWith("', \"claude\", false, false)"))
    }

    @Test
    fun aMessageSentBeforeThePageDrawsGoesOutBehindTheSeed() {
        controller.submit("first")
        send("ready", "{}")
        controller.submit("second")
        assertTrue(surface.scripts.none { it.startsWith("window.lpmSubmit") })

        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        val sent = surface.scripts.dropWhile { !it.startsWith("window.lpmSeed") }
        assertEquals(listOf("live", "first", "second"), sent.map(::decoded))
    }

    @Test
    fun aMessageIsBeingSubmittedUntilThePageHasDeliveredIt() {
        controller.submit("first")
        assertTrue(controller.submitting)
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("second")
        send("submitted", "{}")
        assertTrue(controller.submitting)
        send("submitted", "{}")
        assertFalse(controller.submitting)
    }

    @Test
    fun aPageThatIsLeftClosesOnceItsMessagesAreIn() {
        val closed = mutableListOf<String>()
        controller.whenDelivered { closed += "nothing on its way" }
        assertEquals(listOf("nothing on its way"), closed)

        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("first")
        controller.submit("second")
        controller.whenDelivered { closed += "page" }
        controller.whenDelivered { closed += "screen" }
        send("submitted", "{}")
        assertEquals(1, closed.size)
        send("submitted", "{}")
        assertEquals(listOf("nothing on its way", "page", "screen"), closed)
        later.forEach { it() }
        assertEquals(3, closed.size)
    }

    @Test
    fun aPageThatIsLeftNoLongerSizesTheTerminal() {
        controller.drivesSizeChanged(true)
        send("ready", "{}")
        send("resize", """{"cols":54,"rows":38}""")
        controller.seed("live", reset = true, ptyCols = 54, ptyRows = 38)
        controller.submit("first")
        controller.leave {}
        events.clear()
        send("resize", """{"cols":54,"rows":12}""")
        controller.seed("live", reset = true, ptyCols = 120, ptyRows = 40)
        assertTrue(events.isEmpty())
        assertTrue(surface.scripts.any { it.contains("120, 40") })
    }

    @Test
    fun aPageLostOnceItsLeftIsClosedAndNotReseeded() {
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("first")
        var closed = false
        controller.leave { closed = true }
        controller.pageLost()
        assertTrue(closed)
        assertTrue(events.none { it == "reseed" })
    }

    @Test
    fun aLostPageGoesAtOnceAndItsScreenGetsAnother() {
        send("ready", "{}")
        controller.submit("first")
        controller.pageLost()
        var closed = false
        controller.release(surface) { closed = true }
        assertTrue(closed)
        val next = FakeSurface()
        controller.attach(next)
        controller.drivesSizeChanged(true)
        send("ready", "{}")
        events.clear()
        send("resize", """{"cols":54,"rows":12}""")
        assertEquals(listOf("resize:54x12"), events)
        controller.seed("live", reset = true, ptyCols = 54, ptyRows = 12)
        assertEquals("first", decoded(next.scripts.last { it.startsWith("window.lpmSubmit") }))
    }

    @Test
    fun aMessageWaitsWhileAnotherPageTypes() {
        var mine = false
        var ended = 0
        controller.turn = TypingTurn({ mine }, { ended++ })
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("first")
        assertTrue(controller.submitting)
        assertTrue(surface.scripts.none { it.startsWith("window.lpmSubmit") })
        mine = true
        controller.sendUnsent()
        assertEquals("first", decoded(surface.scripts.last()))
        send("submitted", "{}")
        assertEquals(1, ended)
    }

    @Test
    fun aPageThatNeverSaysItDeliveredClosesInTheEnd() {
        var closed = false
        controller.submit("first")
        controller.whenDelivered { closed = true }
        assertFalse(closed)
        later.single()()
        assertTrue(closed)
    }

    @Test
    fun aMessageHeldInThePageIsHandedBack() {
        val held = mutableListOf<String>()
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("first", "codex", covered = true) { held += "first $it" }
        controller.submit("second", "codex", covered = true) { held += "second $it" }
        controller.submit("third", "codex", covered = true, ended = true) { held += "third $it" }
        assertTrue(surface.scripts.last().endsWith("', \"codex\", true, true)"))
        send("submitted", """{"held":"close"}""")
        send("submitted", "{}")
        send("submitted", """{"held":"quit"}""")
        assertEquals(listOf("first close", "third quit"), held)
    }

    @Test
    fun aLostPageDeliversNothingMore() {
        send("ready", "{}")
        controller.seed("live", reset = true, ptyCols = 0, ptyRows = 0)
        controller.submit("first")
        controller.pageLost()
        assertFalse(controller.submitting)
    }

    @Test
    fun captureReturnsThePagesText() = runTest {
        surface.result = "\"line 1\\nline 2\""
        assertEquals("line 1\nline 2", controller.capture(50))
        assertEquals("window.lpmCapture(50)", surface.scripts.last())
        controller.detach(surface)
        assertEquals("", controller.capture(50))
    }

    @Test
    fun comingBackFromTheBackgroundRevives() {
        controller.foreground()
        assertTrue(events.isEmpty())
        controller.background()
        controller.foreground()
        assertEquals(listOf("revive"), events)
        assertFalse(surface.scripts.contains(TerminalScripts.REVIVE))
        send("ready")
        events.clear()
        controller.background()
        controller.foreground()
        assertEquals(listOf("revive"), events)
        assertEquals(TerminalScripts.REVIVE, surface.scripts.last())
        assertEquals(listOf("resume", "pause", "resume", "pause", "resume"), surface.lifecycle)
    }

    @Test
    fun aLostPageIsRebuiltAndReseeded() {
        send("ready")
        controller.applyFontSize(16)
        val generation = controller.generation
        controller.feed("pending")
        controller.pageLost()
        assertEquals(generation + 1, controller.generation)
        assertFalse(controller.isReady)
        assertEquals(listOf("reseed"), events)

        val fresh = FakeSurface()
        controller.detach(surface)
        controller.attach(fresh)
        controller.seed("snapshot", reset = true, ptyCols = 132, ptyRows = 40)
        controller.onMessage(PageMessage("ready"))
        runQueue()
        assertEquals("window.lpmSetFontSize(16)", fresh.scripts[1])
        assertEquals("snapshot", decoded(fresh.scripts.last()))
        assertTrue(fresh.scripts.last().endsWith("', 132)"))
    }

    @Test
    fun keyboardCallsReachTheSurface() {
        controller.focus()
        controller.hideKeyboard()
        assertEquals(listOf("focus", "blur"), surface.lifecycle)
    }

    private class FakeSurface : TerminalSurface {
        val scripts = mutableListOf<String>()
        val lifecycle = mutableListOf<String>()
        var ground: TerminalTheme? = null
        var result: String? = null

        override fun evaluate(script: String, result: ((String?) -> Unit)?) {
            scripts += script
            result?.invoke(this.result)
        }

        override fun setBackground(theme: TerminalTheme) {
            ground = theme
        }

        override fun focusInput() {
            lifecycle += "focus"
        }

        override fun blurInput() {
            lifecycle += "blur"
        }

        override fun dropInput() {
            lifecycle += "drop"
        }

        override fun pause() {
            lifecycle += "pause"
        }

        override fun resume() {
            lifecycle += "resume"
        }
    }
}
