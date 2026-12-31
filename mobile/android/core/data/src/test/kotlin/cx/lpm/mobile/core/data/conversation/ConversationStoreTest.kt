package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.conversationKey
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ConversationStoreTest {
    private class Fixture(val h: SessionHarness, val socket: FakeSocket) {
        val store: ConversationStore = h.session.store()
        val list: ConversationList get() = store.state.value.lists[TERM] ?: ConversationList()
        val ids: List<String> get() = list.items.map { it.id }

        fun push(items: String, reset: Boolean = false, more: Boolean = false) = receive(
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":$reset,""" +
                """"more":$more,"items":[$items]}"""
        )

        fun receive(frame: String) {
            socket.receive(frame)
            h.scheduler.runCurrent()
        }

        fun loadEarlier() {
            store.loadEarlier(TERM, "api")
            h.scheduler.runCurrent()
        }

        fun loadDetail(item: ConversationItem) {
            store.loadDetail(TERM, "api", item)
            h.scheduler.runCurrent()
        }
    }

    private fun TestScope.ready(): Fixture {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf(LpmClient.AGENT_CONVERSATION_FEATURE))
        val fixture = Fixture(h, socket)
        fixture.receive("""{"t":"projects","projects":[{"name":"api","label":"api"}]}""")
        return fixture
    }

    private fun prompt(id: String) = """{"id":"$id","kind":"prompt","text":"$id"}"""

    private fun tool(id: String, state: String) =
        """{"id":"$id","kind":"tool","what":"run","verb":"Ran","state":"$state"}"""

    @Test
    fun `a watched conversation grows by what changed`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        assertEquals(1, f.socket.sentOf("conversationWatch").size)
        assertFalse(f.list.loaded)

        f.push("${prompt("a")},${tool("b", "running")}", reset = true, more = true)
        assertTrue(f.list.loaded)
        assertTrue(f.list.more)
        f.push("${tool("b", "done")},${prompt("c")}")
        assertEquals(listOf("a", "b", "c"), f.ids)
        assertEquals("Done", f.list.items[1].tool?.state?.name)
    }

    @Test
    fun `keeps the last context reading a frame gave`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        val usage = { left: Int -> ""","usage":{"used":61234,"window":200000,"left":$left}""" }
        fun frame(reset: Boolean, items: String, extra: String = "") =
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,""" +
                """"reset":$reset,"items":[$items]$extra}"""
        f.receive(frame(true, prompt("a"), usage(70)))
        assertEquals(70, f.list.usage?.left)
        f.receive(frame(false, ""))
        assertEquals(70, f.list.usage?.left)
        f.receive(frame(false, "", usage(55)))
        assertEquals(55, f.list.usage?.left)
        f.receive(frame(true, prompt("a")))
        assertEquals(55, f.list.usage?.left)
        assertEquals(listOf("a"), f.ids)
    }

    @Test
    fun `what holds the agent up lasts until a frame doesn't say`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        fun frame(extra: String = "") =
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":false,""" +
                """"items":[]$extra}"""
        val limit = ""","held":{"kind":"limit","when":"at 4am"}"""
        f.receive(frame(limit))
        assertEquals(ConversationHeld.Limit("at 4am"), f.list.held)
        f.receive("""{"t":"conversation","id":"$TERM","project":"api","ok":false,"error":"No"}""")
        assertEquals(ConversationHeld.Limit("at 4am"), f.list.held)
        f.receive(frame())
        assertNull(f.list.held)

        f.receive(frame(limit))
        f.store.unwatch(TERM)
        assertNull("no frame says when it's over", f.list.held)
    }

    @Test
    fun `a new list keeps what was scrolled back to and drops another conversation`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push("${prompt("a")},${prompt("b")},${prompt("c")}", reset = true)
        f.push("${prompt("b")},${prompt("c")},${prompt("d")}", reset = true, more = true)
        assertEquals(listOf("a", "b", "c", "d"), f.ids)
        assertFalse(f.list.more)

        f.push(prompt("z"), reset = true)
        assertEquals(listOf("z"), f.ids)
    }

    @Test
    fun `earlier entries go before the list they were asked for`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(prompt("c"), reset = true, more = true)
        f.loadEarlier()
        assertTrue(f.list.loadingEarlier)
        f.loadEarlier()
        val asked = f.socket.sentOf("conversationPage").single()
        assertEquals("c", asked.string("before"))
        f.receive(
            """{"t":"conversationPage","ok":true,"items":[${prompt("a")},${prompt("b")}],""" +
                """"more":false,"reqId":"${asked.string("reqId")}"}"""
        )
        assertEquals(listOf("a", "b", "c"), f.ids)
        assertFalse(f.list.more)
        assertFalse(f.list.loadingEarlier)
    }

    @Test
    fun `an earlier page for a list that moved on is dropped`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(prompt("c"), reset = true, more = true)
        f.loadEarlier()
        val asked = f.socket.sentOf("conversationPage").single()
        f.push(prompt("z"), reset = true)
        f.receive(
            """{"t":"conversationPage","ok":true,"items":[${prompt("b")}],"more":false,""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        assertEquals(listOf("z"), f.ids)
        assertFalse(f.list.loadingEarlier)
    }

    private fun page(items: String, more: Boolean, reqId: String?) =
        """{"t":"conversationPage","ok":true,"items":[$items],"more":$more,"reqId":"$reqId"}"""

    @Test
    fun `loads back to an entry in as many pages as it takes, then grows once`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(prompt("d"), reset = true, more = true)
        val there = async { f.store.loadBack(TERM, "api", "a") }
        f.h.scheduler.runCurrent()
        val first = f.socket.sentOf("conversationPage").single()
        assertEquals("d" to "a", first.string("before") to first.string("until"))
        f.receive(page(prompt("c"), true, first.string("reqId")))
        assertEquals(listOf("d"), f.ids)
        val second = f.socket.sentOf("conversationPage").last()
        assertEquals("c", second.string("before"))
        f.receive(page("${prompt("a")},${prompt("b")}", true, second.string("reqId")))
        assertTrue(there.await())
        assertEquals(listOf("a", "b", "c", "d"), f.ids)
        assertTrue(f.list.more)
    }

    @Test
    fun `shows the mode the Mac reads and switches it`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        fun mode(value: String) = """"mode":{"value":"$value","label":"$value","choices":[]}"""
        fun frame(extra: String = "") =
            """{"t":"conversation","id":"$TERM","project":"api","ok":true,"reset":false,""" +
                """"items":[]$extra}"""
        f.receive(frame("," + mode("default")))
        assertEquals("default", f.list.mode?.now?.value)

        val switch = async { f.store.setMode(TERM, "api", "plan") }
        f.h.scheduler.runCurrent()
        val sent = f.socket.sentOf("setAgentMode").single()
        assertEquals(TERM, sent.string("terminalId"))
        assertEquals("plan", sent.string("mode"))
        f.receive(
            """{"t":"setAgentMode","ok":true,${mode("plan")},"reqId":"${sent.string("reqId")}"}"""
        )
        assertNull(switch.await())
        assertEquals("plan", f.list.mode?.now?.value)

        val refused = async { f.store.setMode(TERM, "api", "default") }
        f.h.scheduler.runCurrent()
        val reqId = f.socket.sentOf("setAgentMode").last().string("reqId")
        f.receive("""{"t":"setAgentMode","ok":false,"error":"Answer it first.","reqId":"$reqId"}""")
        assertEquals("Answer it first.", refused.await())
        assertEquals("plan", f.list.mode?.now?.value)

        f.receive(frame())
        assertNull(f.list.mode)
    }

    @Test
    fun `pins a message and says why it couldn't`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        assertNull(f.list.pins)
        val pinned = async { f.store.pin(TERM, "api", "a", 5, "Do it") }
        f.h.scheduler.runCurrent()
        val asked = f.socket.sentOf("conversationPin").single()
        assertEquals("Do it", asked.string("text"))
        f.receive(
            """{"t":"conversationPin","ok":true,"pins":[{"id":"a","label":"Do it"}],""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        assertNull(pinned.await())
        assertEquals(listOf(ConversationPin("a", label = "Do it")), f.list.pins)

        val unpinned = async { f.store.unpin(TERM, "api", "a") }
        f.h.scheduler.runCurrent()
        val again = f.socket.sentOf("conversationUnpin").single()
        f.receive(
            """{"t":"conversationUnpin","ok":false,"error":"No","reqId":"${again.string(
                "reqId"
            )}"}"""
        )
        assertEquals("No", unpinned.await())
        assertEquals(1, f.list.pins?.size)
    }

    @Test
    fun `keeps videos while a frame says nothing, and drops them with their conversation`() =
        runTest {
            val f = ready()
            f.store.watch(TERM, "api")
            f.receive(videoFrame(reset = true))
            assertNull("a Mac that makes none says nothing", f.list.videos)
            f.receive(videoFrame(reset = true, ""","videos":[$VIDEO]"""))
            f.receive(videoFrame(reset = false))
            assertEquals(listOf("v"), f.list.videos?.map { it.id })
            f.receive(videoFrame(reset = false, ""","videos":[]"""))
            assertEquals(emptyList<AnswerVideo>(), f.list.videos)
            f.receive(videoFrame(reset = true, ""","videosOff":"Videos need Claude Code""""))
            assertNull(f.list.videos)
            assertEquals("Videos need Claude Code", f.list.videosOff)
        }

    @Test
    fun `asks for a video and says why one couldn't be made`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.receive(videoFrame(reset = true, ""","videos":[]"""))
        val made = async { f.store.makeVideo(TERM, "api", "a", AnswerVideoDepth.STEPS, null) }
        f.h.scheduler.runCurrent()
        val asked = f.socket.sentOf("answerVideo").single()
        assertEquals("steps", asked.string("depth"))
        val reqId = asked.string("reqId")
        f.receive("""{"t":"answerVideo","ok":true,"videos":[$VIDEO],"reqId":"$reqId"}""")
        assertNull(made.await())
        assertEquals(listOf("a"), f.list.videos?.map { it.item })

        val removed = async { f.store.removeVideo(TERM, "v") }
        f.h.scheduler.runCurrent()
        val again = f.socket.sentOf("answerVideoRemove").single().string("reqId")
        f.receive("""{"t":"answerVideoRemove","ok":false,"error":"No","reqId":"$again"}""")
        assertEquals("No", removed.await())
        assertEquals(1, f.list.videos?.size)
    }

    private fun videoFrame(reset: Boolean, extra: String = "") =
        """{"t":"conversation","id":"$TERM","ok":true,"reset":$reset,"items":[]$extra}"""

    @Test
    fun `a step is read once, and again once it ends`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(tool("b", "running"), reset = true)
        f.loadDetail(f.list.items.single())
        f.loadDetail(f.list.items.single())
        val asked = f.socket.sentOf("conversationDetail").single()
        f.receive(
            """{"t":"conversationDetail","ok":true,"parts":[{"style":"code","text":"ls"}],""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        val key = ConversationStore.detailKey(TERM, f.list.items.single())
        assertEquals(
            ConversationDetail.Parts(
                listOf(ConversationPart("", ConversationPart.Style.Code, "ls"))
            ),
            f.store.state.value.details[key]
        )
        f.push(tool("b", "done"))
        f.loadDetail(f.list.items.single())
        assertEquals(2, f.socket.sentOf("conversationDetail").size)
    }

    @Test
    fun `a cut step's whole output is read on asking, and shown only then`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(tool("b", "done"), reset = true)
        val item = f.list.items.single()
        val key = ConversationStore.detailKey(TERM, item)
        fun parts(rest: String) = f.receive(
            """{"t":"conversationDetail","ok":true,"parts":[{"style":"code",$rest}],""" +
                """"reqId":"${f.socket.sentOf("conversationDetail").last().string("reqId")}"}"""
        )
        fun shown() = (f.store.state.value.details[key] as ConversationDetail.Parts).parts.single()
        f.loadDetail(item)
        parts(""""text":"…\nend","earlier":9""")
        assertEquals("end" to 9, shown().text to shown().earlier)

        val copied = async { f.store.loadWhole(TERM, "api", item, show = false) }
        f.h.scheduler.runCurrent()
        assertEquals(true, f.socket.sentOf("conversationDetail").last().bool("whole"))
        parts(""""text":"All of it\nend"""")
        assertEquals("All of it\nend", copied.await()?.single()?.text)
        assertTrue(shown().cut)

        val loaded = async { f.store.loadWhole(TERM, "api", item, show = true) }
        f.h.scheduler.runCurrent()
        parts(""""text":"All of it\nend"""")
        loaded.await()
        assertEquals("All of it\nend", shown().text)
        assertFalse(shown().cut)
    }

    private val cut = """{"id":"a","kind":"prompt","text":"Count the log: 10:00 sav…","cut":true}"""

    @Test
    fun `the rest of a long prompt is read once`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(cut, reset = true)
        val item = f.list.items.single()
        val lost = async { f.store.readWholePrompt(TERM, "api", item) }
        f.h.scheduler.runCurrent()
        f.receive(
            """{"t":"conversationDetail","ok":false,"error":"Gone.",""" +
                """"reqId":"${f.socket.sentOf("conversationDetail").last().string("reqId")}"}"""
        )
        assertNull(lost.await())
        val read = async { f.store.readWholePrompt(TERM, "api", item) }
        f.h.scheduler.runCurrent()
        f.receive(
            """{"t":"conversationDetail","ok":true,""" +
                """"parts":[{"style":"markdown","text":"All of it"}],""" +
                """"reqId":"${f.socket.sentOf("conversationDetail").last().string("reqId")}"}"""
        )
        assertEquals("All of it", read.await())
        assertEquals("All of it", f.store.readWholePrompt(TERM, "api", item))
        assertEquals(2, f.socket.sentOf("conversationDetail").size)
    }

    @Test
    fun `the rest of what an agent was asked is read from its own chat`() = runTest {
        val f = ready()
        val key = conversationKey(TERM, "call")
        f.store.watch(key, "api")
        f.receive(
            """{"t":"conversation","id":"$TERM","agent":"call","project":"api","ok":true,""" +
                """"reset":true,"items":[$cut]}"""
        )
        val item = f.store.state.value.lists.getValue(key).items.single()
        val read = async { f.store.readWholePrompt(key, "api", item) }
        f.h.scheduler.runCurrent()
        val asked = f.socket.sentOf("conversationDetail").single()
        assertEquals("call", asked.string("agent"))
        f.receive(
            """{"t":"conversationDetail","ok":true,""" +
                """"parts":[{"style":"markdown","text":"All of it"}],""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        assertEquals("All of it", read.await())
        val held = f.store.state.value.held
        assertEquals("All of it", ConversationStore.wholePrompt(held, key, item))
        assertNull(ConversationStore.wholePrompt(held, TERM, item))
    }

    @Test
    fun `a long prompt sent from here is known by its start`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.store.noteSent(TERM, "Count the log: 10:00 saved, 10:01 the end")
        f.push(cut, reset = true)
        assertTrue(f.list.sending.isEmpty())
    }

    @Test
    fun `a step that moves on shows what it had until what it has now is read`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(tool("b", "running"), reset = true)
        f.loadDetail(f.list.items.single())
        f.receive(
            """{"t":"conversationDetail","ok":true,"parts":[{"style":"code","text":"ls"}],""" +
                """"reqId":"${f.socket.sentOf("conversationDetail").last().string("reqId")}"}"""
        )
        val shown = { s: ConversationState ->
            ConversationStore.detail(s.details, s.held, TERM, f.list.items.single())
        }
        val before = ConversationDetail.Parts(
            listOf(ConversationPart("", ConversationPart.Style.Code, "ls"))
        )
        f.push(tool("b", "done"))
        assertEquals(before, shown(f.store.state.value))
        f.loadDetail(f.list.items.single())
        assertEquals(before, shown(f.store.state.value))
        f.receive(
            """{"t":"conversationDetail","ok":false,"error":"Gone.",""" +
                """"reqId":"${f.socket.sentOf("conversationDetail").last().string("reqId")}"}"""
        )
        assertEquals(ConversationDetail.Failed("Gone."), shown(f.store.state.value))
        val elsewhere = f.store.state.value.held
        assertEquals(
            null,
            ConversationStore.detail(emptyMap(), elsewhere, "t9", f.list.items.single())
        )
    }

    @Test
    fun `a step the Mac never answers says so`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(tool("b", "done"), reset = true)
        f.loadDetail(f.list.items.single())
        settleAlive(f.socket, 20_000)
        val key = ConversationStore.detailKey(TERM, f.list.items.single())
        assertEquals(
            ConversationDetail.Failed("The Mac didn't answer in time."),
            f.store.state.value.details[key]
        )
    }

    @Test
    fun `a step asked for when the link drops says so`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.push(tool("b", "done"), reset = true)
        f.loadDetail(f.list.items.single())
        val key = ConversationStore.detailKey(TERM, f.list.items.single())
        f.store.onConnectionReset()
        f.h.scheduler.runCurrent()
        assertEquals(
            ConversationDetail.Failed("Lost the connection to the Mac."),
            f.store.state.value.details[key]
        )
    }

    @Test
    fun `a prompt sent from here shows until the transcript has it`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        assertTrue(f.h.terminals.submit(TERM, "ignored: nothing watches"))
        assertEquals(emptyList<String>(), f.list.sending.map { it.text })

        f.store.watch(TERM, "api")
        f.push("", reset = true)
        assertTrue(f.h.terminals.submit(TERM, " hello "))
        assertEquals(listOf("hello"), f.list.sending.map { it.text })
        f.push(prompt("a"))
        assertEquals(emptyList<String>(), f.list.sending.map { it.text })
    }

    @Test
    fun `a prompt sent without scrolling says the reader stays`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        assertTrue(f.h.terminals.submit(TERM, "a"))
        assertTrue(f.h.terminals.submit(TERM, "b", stay = true))
        assertEquals(listOf(false, true), f.list.sending.map { it.stay })
    }

    @Test
    fun `a queued prompt outlasts the list sent again, until a prompt brings it`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        f.h.terminals.submit(TERM, "b")
        f.h.terminals.submit(TERM, "b")
        f.h.terminals.submit(TERM, "c")
        assertEquals(listOf("b", "b", "c"), f.list.sending.map { it.text })

        // A reconnect sends the list again: what it already had says nothing of the queue.
        f.push(prompt("a"), reset = true)
        assertEquals(listOf("b", "b", "c"), f.list.sending.map { it.text })

        // Each prompt it brings takes one of the same words, whatever its spacing.
        val spaced = """{"id":"x","kind":"prompt","text":" b "}"""
        f.push("${prompt("a")},${prompt("c")},$spaced", reset = true)
        assertEquals(listOf("b"), f.list.sending.map { it.text })
    }

    @Test
    fun `a prompt has its time from when it's in the terminal`() = runTest {
        val f = ready()
        var submitting = true
        f.h.terminals.openTerminalScreen(TERM, this, hooks { submitting })
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.h.terminals.submit(TERM, "hello")
        settleAlive(f.socket, 25_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })
        submitting = false
        settleAlive(f.socket, 11_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })
        settleAlive(f.socket, 2_000)
        assertEquals(listOf(true), f.list.sending.map { it.failed })
    }

    @Test
    fun `a prompt that never shows up fails once the agent isn't working`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.h.terminals.submit(TERM, "hello")
        settleAlive(f.socket, 11_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })
        settleAlive(f.socket, 2_000)
        assertEquals(listOf(true), f.list.sending.map { it.failed })
        f.store.dismissSending(TERM, f.list.sending.single().id)
        assertEquals(0, f.list.sending.size)
    }

    @Test
    fun `a prompt off screen isn't said to have failed until its chat is read again`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        f.h.terminals.submit(TERM, "hello")
        f.store.unwatch(TERM)
        settleAlive(f.socket, 30_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })

        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        settleAlive(f.socket, 11_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })
        settleAlive(f.socket, 2_000)
        assertEquals(listOf(true), f.list.sending.map { it.failed })
    }

    @Test
    fun `a prompt that landed further back than a whole list goes is looked for there`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        f.h.terminals.submit(TERM, "continue")
        f.h.terminals.submit(TERM, "lost")
        f.store.unwatch(TERM)

        f.store.watch(TERM, "api")
        f.push(tool("z", "done"), reset = true, more = true)
        assertEquals(listOf("continue", "lost"), f.list.sending.map { it.text })
        val first = f.socket.sentOf("conversationPage").single()
        assertEquals("z", first.string("before"))
        f.receive(page(tool("y", "done"), true, first.string("reqId")))
        val second = f.socket.sentOf("conversationPage").last()
        assertEquals("y", second.string("before"))
        val back = "${prompt("lost")},${prompt("a")},${prompt("continue")},${tool("x", "done")}"
        f.receive(page(back, true, second.string("reqId")))
        assertEquals(listOf("lost"), f.list.sending.map { it.text })
        assertEquals(listOf("z"), f.ids)

        settleAlive(f.socket, 13_000)
        assertEquals(listOf(true), f.list.sending.map { it.failed })
        assertEquals(2, f.socket.sentOf("conversationPage").size)
    }

    private fun TestScope.away(vararg sending: String): Fixture {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push(prompt("a"), reset = true)
        sending.forEach { f.h.terminals.submit(TERM, it) }
        f.store.unwatch(TERM)
        return f
    }

    private fun Fixture.answerPage(items: String) = receive(
        page(items, true, socket.sentOf("conversationPage").last().string("reqId"))
    )

    private fun Fixture.stillSending() = list.stillSending.map { it.text to it.failed }

    @Test
    fun `what couldn't be read is asked for again before a prompt is said to have failed`() =
        runTest {
            val f = away("continue")
            f.store.watch(TERM, "api")
            f.push(tool("z", "done"), reset = true, more = true)
            settleAlive(f.socket, 25_000)
            assertEquals(2, f.socket.sentOf("conversationPage").size)
            assertEquals(listOf("continue" to false), f.stillSending())
            f.answerPage("${prompt("a")},${prompt("continue")},${tool("x", "done")}")
            assertEquals(emptyList<Any>(), f.stillSending())
        }

    @Test
    fun `a whole list that comes once the chat is left still has what came before it read`() =
        runTest {
            val f = away("continue")
            f.push(tool("z", "done"), reset = true, more = true)
            assertEquals(0, f.socket.sentOf("conversationPage").size)
            f.store.watch(TERM, "api")
            f.push(tool("z", "done"), reset = true, more = true)
            f.answerPage("${prompt("a")},${prompt("continue")},${tool("x", "done")}")
            assertEquals(emptyList<Any>(), f.stillSending())
        }

    @Test
    fun `a prompt the list has isn't shown on its way while the rest is read`() = runTest {
        val f = away("continue", "next")
        f.store.watch(TERM, "api")
        f.push("${prompt("continue")},${tool("z", "done")}", reset = true, more = true)
        assertEquals(1, f.socket.sentOf("conversationPage").size)
        assertEquals(listOf("next" to false), f.stillSending())
    }

    @Test
    fun `a prompt in other words is known once what came before it is read`() = runTest {
        val f = away("continue")
        f.store.watch(TERM, "api")
        f.push("${prompt("reworded")},${tool("z", "done")}", reset = true, more = true)
        assertEquals(listOf("continue" to false), f.stillSending())
        f.answerPage("${prompt("a")},${tool("x", "done")}")
        assertEquals(emptyList<Any>(), f.stillSending())
    }

    @Test
    fun `a prompt sent while the rest is read takes no entry from before it`() = runTest {
        val f = away("continue")
        f.store.watch(TERM, "api")
        f.push(tool("z", "done"), reset = true, more = true)
        f.h.terminals.submit(TERM, "later")
        f.answerPage("${prompt("a")},${prompt("continue")},${prompt("typed elsewhere")}")
        assertEquals(listOf("later" to false), f.stillSending())
        f.push(prompt("later"))
        assertEquals(emptyList<Any>(), f.stillSending())
    }

    @Test
    fun `nothing more is read once the prompt is dismissed`() = runTest {
        val f = away("continue")
        f.store.watch(TERM, "api")
        f.push(tool("z", "done"), reset = true, more = true)
        f.store.dismissSending(TERM, f.list.sending.single().id)
        settleAlive(f.socket, 60_000)
        assertEquals(1, f.socket.sentOf("conversationPage").size)
        assertNull(f.list.gap)
    }

    @Test
    fun `a prompt kept out of an open panel fails at once and says what's in the way`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.h.terminals.submit(TERM, "/model")
        f.h.terminals.submit(TERM, "hello ")
        f.h.terminals.submit(TERM, "ls")
        f.store.noteHeld(TERM, "/model", PromptHold.of("cancel"))
        f.store.noteHeld(TERM, "hello ", PromptHold.of("close"))
        f.store.noteHeld(TERM, "ls", PromptHold.of("quit"))
        assertEquals(listOf(true, true, true), f.list.sending.map { it.failed })
        settleAlive(f.socket, 13_000)
        assertEquals(
            listOf(PromptHold.Stays, PromptHold.Closes, PromptHold.Quit),
            f.list.sending.map { it.heldBy }
        )
        assertEquals(listOf(false, false, false), f.list.sending.map { it.inTerminal })
    }

    @Test
    fun `a shell command has all the time it takes`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.h.terminals.submit(TERM, "!npm test")
        settleAlive(f.socket, 60_000)
        assertEquals(listOf(false), f.list.sending.map { it.failed })
        assertTrue(f.list.sending.single().shell)
    }

    @Test
    fun `a command that never shows up points to the terminal and lets the next prompt settle`() =
        runTest {
            val f = ready()
            f.h.terminals.openTerminalScreen(TERM, this, hooks())
            f.store.watch(TERM, "api")
            f.push("", reset = true)
            f.h.terminals.submit(TERM, "/status")
            settleAlive(f.socket, 13_000)
            assertEquals(listOf(true), f.list.sending.map { it.inTerminal })
            assertEquals(listOf(false), f.list.sending.map { it.failed })
            f.h.terminals.submit(TERM, "next")
            f.push(prompt("a"))
            assertEquals(listOf("/status"), f.list.sending.map { it.text })
        }

    @Test
    fun `a path that starts a message isn't a command`() {
        assertFalse(PendingPrompt("1", "/Users/me/shot.png what is this?").command)
        assertTrue(PendingPrompt("1", "/compact").command)
    }

    @Test
    fun `a prompt that shows up settles the oldest still on its way, not a failed one`() = runTest {
        val f = ready()
        f.h.terminals.openTerminalScreen(TERM, this, hooks())
        f.store.watch(TERM, "api")
        f.push("", reset = true)
        f.h.terminals.submit(TERM, "lost")
        settleAlive(f.socket, 13_000)
        f.h.terminals.submit(TERM, "next")
        f.push(prompt("a"))
        assertEquals(listOf("lost"), f.list.sending.map { it.text })
        assertTrue(f.list.sending.single().failed)
    }

    @Test
    fun `the last screen to go ends the watch`() = runTest {
        val f = ready()
        f.store.watch(TERM, "api")
        f.store.watch(TERM, "api")
        f.store.unwatch(TERM)
        assertEquals(0, f.socket.sentOf("conversationUnwatch").size)
        f.store.unwatch(TERM)
        assertEquals(1, f.socket.sentOf("conversationUnwatch").size)
    }

    @Test
    fun `an attached image is fetched once and kept`() = runTest {
        val f = ready()
        f.store.loadImage(TERM, "api", "a", 0)
        f.store.loadImage(TERM, "api", "a", 0)
        f.h.scheduler.runCurrent()
        val asked = f.socket.sentOf("conversationImage").single()
        assertEquals("a", asked.string("item"))
        assertEquals(0, asked.int("index"))
        val key = ConversationStore.imageKey(TERM, "a", 0)
        assertEquals(ConversationImage.Loading, f.store.state.value.images[key])
        f.receive(
            """{"t":"conversationImage","ok":true,"mime":"image/png","data":"AQID",""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        val loaded = f.store.state.value.images[key] as ConversationImage.Loaded
        assertEquals(listOf<Byte>(1, 2, 3), loaded.data.toList())
        f.store.loadImage(TERM, "api", "a", 0)
        f.h.scheduler.runCurrent()
        assertEquals(1, f.socket.sentOf("conversationImage").size)
    }

    @Test
    fun `an image the Mac can't send says why and is asked for again`() = runTest {
        val f = ready()
        f.store.loadImage(TERM, "api", "a", 1)
        f.h.scheduler.runCurrent()
        val asked = f.socket.sentOf("conversationImage").single()
        f.receive(
            """{"t":"conversationImage","ok":false,"error":"Gone","reqId":"${asked.string(
                "reqId"
            )}"}"""
        )
        val key = ConversationStore.imageKey(TERM, "a", 1)
        assertEquals(ConversationImage.Failed("Gone"), f.store.state.value.images[key])
        f.store.loadImage(TERM, "api", "a", 1)
        f.h.scheduler.runCurrent()
        assertEquals(2, f.socket.sentOf("conversationImage").size)
    }

    @Test
    fun `what came in since the reader last looked starts under a divider`() = runTest {
        val f = ready()
        val seen = f.store.seen
        // Marking needs an open screen.
        seen.mark(TERM, "a")
        assertEquals(null, f.h.prefs.string("conversation.seen"))

        seen.begin(TERM)
        f.store.watch(TERM, "api")
        f.push("${prompt("a")},${prompt("b")}", reset = true)
        assertEquals(null, visit(f)?.firstNew(f.list.items))
        seen.mark(TERM, "b")
        assertEquals("""[["t-1","b"]]""", f.h.prefs.string("conversation.seen"))
        seen.end(TERM)
        f.store.unwatch(TERM)

        // Opened again: what the Mac had then, after "b", is new; what comes in
        // while the reader watches isn't.
        seen.begin(TERM)
        f.store.watch(TERM, "api")
        f.push("${prompt("a")},${prompt("b")},${prompt("c")},${prompt("d")}", reset = true)
        f.push(prompt("e"))
        assertEquals("c", visit(f)?.firstNew(f.list.items))
        seen.mark(TERM, "e")
        assertEquals("c", visit(f)?.firstNew(f.list.items))
        assertEquals("""[["t-1","e"]]""", f.h.prefs.string("conversation.seen"))
        seen.end(TERM)
        assertEquals(null, visit(f))
    }

    @Test
    fun `the reader's place is kept for the latest tabs`() = runTest {
        val f = ready()
        val seen = f.store.seen
        (0..200).forEach { n ->
            seen.begin("t$n")
            seen.mark("t$n", "e")
        }
        val kept = f.h.prefs.string("conversation.seen").orEmpty()
        assertFalse(kept.contains("\"t0\""))
        assertTrue(kept.endsWith("""["t200","e"]]"""))
        assertEquals(200, Regex("""\["t""").findAll(kept).count())
    }

    private fun visit(f: Fixture) = f.store.seen.visits.value[TERM]

    private fun hooks(submitting: () -> Boolean = { false }) = TerminalHooks(
        seed = { _, _, _, _ -> },
        output = {},
        submit = {},
        capture = { _, done -> done("") },
        submitting = submitting
    )

    private companion object {
        const val TERM = "t-1"
        const val VIDEO = """{"id":"v","item":"a","depth":"idea","stage":"making","step":0}"""
    }
}
