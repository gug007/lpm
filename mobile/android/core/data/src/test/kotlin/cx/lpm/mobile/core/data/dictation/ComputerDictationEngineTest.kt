package cx.lpm.mobile.core.data.dictation

import cx.lpm.mobile.core.model.DictationEvent
import java.util.Base64
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ComputerDictationEngineTest {
    private class FakeMicrophone(val opens: Boolean = true) : DictationMicrophone {
        var onPiece: ((ByteArray) -> Unit)? = null
        var closed = false

        override fun open(meter: DictationMeter, onPiece: (ByteArray) -> Unit): Boolean {
            this.onPiece = onPiece
            return opens
        }

        override fun close() {
            closed = true
        }

        fun say(vararg pieces: String) = pieces.forEach { onPiece?.invoke(it.toByteArray()) }
    }

    private val sent = mutableListOf<JsonObject>()
    private val posted = ArrayDeque<() -> Unit>()
    private val heard = mutableListOf<String>()
    private var result: DictationResult? = null
    private val microphone = FakeMicrophone()
    private var backlog = 0L
    private var clock = 0L
    private val wire = DictationWire(
        send = { sent += Json.parseToJsonElement(it) as JsonObject },
        backlog = { backlog }
    )

    private fun engine(scope: CoroutineScope, mic: DictationMicrophone = microphone) =
        ComputerDictationEngine(
            wire = wire,
            post = { posted.addLast(it) },
            scope = scope,
            microphone = mic,
            now = { clock }
        )

    private fun ComputerDictationEngine.begin() =
        start(DictationMeter(), { heard += it }, { result = it })

    private fun ComputerDictationEngine.reconnect() {
        linkReady(wire)
        apply(event("started"))
    }

    private fun runPosted() {
        while (posted.isNotEmpty()) posted.removeFirst()()
    }

    private val frames: List<String> get() = sent.map { it.getValue("t").jsonPrimitive.content }
    private val take: String get() = sent.last().getValue("id").jsonPrimitive.content

    /** What the Mac has of each take it was started on. */
    private val takes: List<List<String>>
        get() = sent.map { it.getValue("id").jsonPrimitive.content }.distinct().map { id ->
            sent.filter { it.getValue("id").jsonPrimitive.content == id }.mapNotNull { frame ->
                frame["pcm"]?.let { String(Base64.getDecoder().decode(it.jsonPrimitive.content)) }
            }
        }

    private fun words(count: Int, from: Int = 1) = Array(count) { "piece ${from + it}" }

    private fun say(count: Int, from: Int = 1) {
        microphone.say(*words(count, from))
        runPosted()
    }

    private fun event(kind: String, text: String = "", code: String = "", message: String = "") =
        DictationEvent(take, kind, text, code, message)

    @Test
    fun `audio goes out in order and Stop can't pass what's still queued`() = runTest {
        val engine = engine(backgroundScope)
        assertNull(engine.begin())
        microphone.say("one", "two")
        engine.stop()
        assertTrue(microphone.closed)
        assertEquals(listOf("dictateStart"), frames)
        runPosted()
        assertEquals(listOf("dictateStart", "dictateAudio", "dictateAudio", "dictateStop"), frames)
        assertEquals(listOf(listOf("one", "two")), takes)
    }

    @Test
    fun `the transcript is the take's result, and live words show on the way`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        engine.apply(event("partial", text = "run the"))
        engine.stop()
        engine.apply(event("transcript", text = "Run the tests."))
        assertEquals(listOf("run the"), heard)
        assertEquals(DictationResult.Words("Run the tests."), result)
    }

    @Test
    fun `nothing said is a retry, and the Mac's own refusal is shown as it wrote it`() = runTest {
        val quiet = engine(backgroundScope)
        quiet.begin()
        quiet.apply(event("error", code = "no_speech", message = "No speech detected."))
        assertEquals(DictationResult.Failed(DictationFailure.NoSpeech), result)

        sent.clear()
        val busy = engine(backgroundScope)
        busy.begin()
        busy.apply(event("error", code = "busy", message = "VoiceToText is already recording."))
        assertEquals(
            DictationResult.Failed(DictationFailure.Computer("VoiceToText is already recording.")),
            result
        )
        assertTrue(DictationFailure.Computer("").canRetry)
    }

    @Test
    fun `a drop mid-take keeps listening and sends all of it again`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(30)
        engine.linkLost()
        assertTrue(!microphone.closed)
        say(12, from = 31)
        assertEquals(1, takes.size)

        engine.linkReady(wire)
        assertEquals(listOf(words(30).toList(), emptyList()), takes)
        engine.apply(event("started"))
        assertEquals(listOf(words(30).toList(), words(42).toList()), takes)
        assertNull(result)

        engine.stop()
        runPosted()
        assertEquals("dictateStop", frames.last())
        engine.apply(event("transcript", text = "All of it."))
        assertEquals(DictationResult.Words("All of it."), result)
        assertTrue(!engine.canResend)
    }

    @Test
    fun `stopped with no link, it waits, then can be sent again`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(25)
        engine.linkLost()
        engine.stop()
        runPosted()
        advanceBy(this, 29_000)
        assertNull(result)
        advanceBy(this, 2_000)
        assertEquals(
            DictationResult.Failed(DictationFailure.Computer("Lost the connection to your Mac.")),
            result
        )
        assertTrue(engine.canResend)

        engine.linkReady(wire)
        assertEquals(1, takes.size)
        result = null
        engine.resend({ heard += it }, { result = it })
        engine.apply(event("started"))
        assertEquals(listOf(words(25).toList(), words(25).toList()), takes)
        assertEquals("dictateStop", frames.last())
        engine.apply(event("transcript", text = "Kept."))
        assertEquals(DictationResult.Words("Kept."), result)
    }

    @Test
    fun `an answer lost with the link is asked for again`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(5)
        engine.stop()
        runPosted()
        engine.linkLost()
        engine.reconnect()
        assertEquals(listOf(words(5).toList(), words(5).toList()), takes)
        assertEquals("dictateStop", frames.last())
    }

    @Test
    fun `a busy Mac is asked again only after a drop, and not forever`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(25)
        engine.linkLost()
        engine.linkReady(wire)
        val busy = "VoiceToText is already recording."
        engine.apply(event("error", code = "busy", message = busy))
        assertNull(result)
        advanceBy(this, 3_000)
        engine.apply(event("started"))
        assertEquals(listOf(25, 0, 25), takes.map { it.size })

        clock += 101_000
        engine.apply(event("error", code = "busy", message = busy))
        assertEquals(DictationResult.Failed(DictationFailure.Computer(busy)), result)
        assertTrue(engine.canResend)
    }

    @Test
    fun `a slow link is never handed the whole take at once`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        backlog = 128 * 1024L
        say(40)
        engine.stop()
        runPosted()
        advanceBy(this, 1_000)
        assertEquals(listOf("dictateStart"), frames)
        backlog = 0
        advanceBy(this, 50)
        assertEquals(listOf(words(40).toList()), takes)
        assertEquals("dictateStop", frames.last())
    }

    @Test
    fun `live words stay up while the take is heard again`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(5)
        engine.apply(event("partial", text = "run the tests"))
        engine.linkLost()
        engine.reconnect()
        engine.apply(event("partial", text = "run"))
        engine.apply(event("partial", text = "run the tests now"))
        assertEquals(listOf("run the tests", "run the tests now"), heard)

        engine.linkLost()
        engine.stop()
        runPosted()
        advanceBy(this, 31_000)
        assertEquals(DictationResult.Words("run the tests now"), result)
    }

    @Test
    fun `live words that cover little of the take don't replace it`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        say(5)
        engine.apply(event("partial", text = "run the tests"))
        engine.linkLost()
        say(40, from = 6)
        engine.stop()
        runPosted()
        advanceBy(this, 31_000)
        assertTrue(result is DictationResult.Failed)
        assertTrue(engine.canResend)
    }

    @Test
    fun `silence, a moment's take and another Mac leave nothing to send`() = runTest {
        val silent = engine(backgroundScope)
        silent.begin()
        say(25)
        silent.apply(event("error", code = "no_speech"))
        assertTrue(!silent.canResend)

        val short = engine(backgroundScope)
        short.begin()
        say(5)
        short.apply(event("error", code = "busy", message = "Busy."))
        assertEquals(DictationResult.Failed(DictationFailure.Computer("Busy.")), result)
        assertTrue(!short.canResend)

        val left = engine(backgroundScope)
        left.begin()
        say(25)
        left.macLeft()
        assertEquals(
            DictationResult.Failed(DictationFailure.Computer("Lost the connection to your Mac.")),
            result
        )
        assertTrue(!left.canResend)
        assertTrue(microphone.closed)
    }

    @Test
    fun `a cancelled take tells the Mac and sends nothing that was still queued`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        microphone.say("late")
        engine.cancel()
        runPosted()
        assertEquals(listOf("dictateStart", "dictateCancel"), frames)
        engine.apply(event("transcript", text = "too late"))
        assertNull(result)
    }

    @Test
    fun `another take's answer is ignored`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        engine.apply(DictationEvent("old-take", "transcript", "stale", "", ""))
        assertNull(result)
    }

    @Test
    fun `a mic that won't open takes the take back`() = runTest {
        val engine = engine(backgroundScope, FakeMicrophone(opens = false))
        assertEquals(DictationFailure.Unavailable, engine.begin())
        assertEquals(listOf("dictateStart", "dictateCancel"), frames)
        engine.apply(event("transcript", text = "unwanted"))
        assertNull(result)
    }

    @Test
    fun `a lost answer ends the wait, and any word from the Mac extends it`() = runTest {
        val engine = engine(backgroundScope)
        engine.begin()
        engine.stop()
        advanceBy(this, 299_000)
        engine.apply(event("state"))
        advanceBy(this, 299_000)
        assertNull(result)
        advanceBy(this, 2_000)
        assertEquals(
            DictationResult.Failed(
                DictationFailure.Computer("Your Mac didn't send the words back.")
            ),
            result
        )
    }

    private fun advanceBy(scope: TestScope, millis: Long) {
        scope.advanceTimeBy(millis)
        scope.runCurrent()
    }
}
