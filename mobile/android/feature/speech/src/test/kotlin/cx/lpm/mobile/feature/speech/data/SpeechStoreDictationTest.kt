package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.SpeechFixture
import cx.lpm.mobile.feature.speech.data.SpeechState.Mode
import java.util.Base64
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SpeechStoreDictationTest {
    private fun SpeechFixture.dictate() = dictation.start("a", SessionKey.Live) {}

    private val SpeechFixture.mode: Mode get() = store.state.value.mode

    @Test
    fun `reading is quiet while dictating and goes on from the word it was on`() = runTest {
        val f = SpeechFixture(this)
        f.toggle("One two three. Four five.")
        f.engine.start(0)
        f.engine.range(0, 4, 7)

        f.dictate()
        assertEquals(Mode.Paused, f.mode)
        assertTrue(f.engine.queue.isEmpty())
        f.store.togglePause()
        f.store.skip(1)
        f.store.skip(-1)
        assertTrue("the microphone is still open", f.engine.queue.isEmpty())

        f.take.words("Hello")
        assertEquals(Mode.Speaking, f.mode)
        assertEquals(listOf("One two three.", "Four five."), f.engine.queue.map { it.text })
    }

    @Test
    fun `it goes on after a take that failed or was dropped`() = runTest {
        val f = SpeechFixture(this)
        f.toggle("One two.")
        f.dictate()
        f.dictation.cancel()
        assertEquals(Mode.Speaking, f.mode)

        f.take.refuse = DictationFailure.Unavailable
        f.dictate()
        assertEquals(Mode.Speaking, f.mode)
    }

    @Test
    fun `a reading that was paused or stopped stays so`() = runTest {
        val f = SpeechFixture(this)
        f.toggle("One two.")
        f.store.pause()
        f.dictate()
        f.take.words("Hello")
        assertEquals(Mode.Paused, f.mode)

        f.store.resume()
        f.dictate()
        f.store.stop()
        f.take.words("Hello")
        assertEquals(Mode.Idle, f.mode)
    }

    @Test
    fun `audio the Mac sends meanwhile waits for the take to end`() = runTest {
        val f = SpeechFixture(this)
        f.prefs.setSpeechEngine(SpeechPrefs.ENGINE_MAC)
        f.toggle("One two.")
        f.dictate()
        val audio = Base64.getEncoder().encodeToString("aac".toByteArray())
        f.store.receiveSpeech(f.requests.single().first, audio, null)
        val clip = f.clips.made.single()
        assertFalse(clip.playing)
        assertEquals(Mode.Paused, f.mode)

        f.take.words("Hello")
        assertTrue(clip.playing)
        assertEquals(Mode.Speaking, f.mode)
    }
}
