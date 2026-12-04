package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.feature.speech.SpeechFixture
import cx.lpm.mobile.feature.speech.data.SpeechState.Mode
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A sentence tapped to read on from, and the conversation following what's read. */
@RunWith(RobolectricTestRunner::class)
class SpeechStoreJumpTest {
    @Test
    fun `a reading is followed until the reader scrolls, and coming back asks for a scroll`() =
        runTest {
            val f = SpeechFixture(this)
            f.store.stopFollowing()
            assertEquals(SpeechState(), f.store.state.value)

            f.toggle(DOC)
            assertTrue(f.store.state.value.following)
            assertEquals(0, f.store.state.value.followRequest)

            f.store.stopFollowing()
            assertFalse(f.store.state.value.following)
            f.store.follow()
            assertTrue(f.store.state.value.following)
            assertEquals(1, f.store.state.value.followRequest)

            f.store.stop()
            assertFalse(f.store.state.value.following)
        }

    @Test
    fun `the player knows the sentence, how many there are and where each starts`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(1)

        val s = f.store.state.value
        assertEquals(1, s.segment)
        assertEquals(3, s.segmentCount)
        assertEquals("All tests passed.", s.nowSaying)
        assertEquals(listOf(0.0, 7.0 / TOTAL, 24.0 / TOTAL), s.segmentStarts)
    }

    @Test
    fun `a tap reads on from the sentence under it with the phone's voice`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(0)
        f.store.stopFollowing()

        f.store.jump(block = 1, offset = 20)

        assertEquals(listOf("Nothing to do."), f.engine.queue.map { it.text })
        val s = f.store.state.value
        assertEquals(2, s.segment)
        assertEquals("Nothing to do.", s.nowSaying)
        assertEquals(1, s.mark?.block)
        assertTrue(s.following)
        assertEquals(1, s.followRequest)
    }

    @Test
    fun `a tap while paused plays from there`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(0)
        f.store.togglePause()

        f.store.jump(block = 1, offset = 0)

        assertEquals(Mode.Speaking, f.store.state.value.mode)
        assertEquals(listOf("All tests passed.", "Nothing to do."), f.engine.queue.map { it.text })
    }

    @Test
    fun `a tap where nothing is read does nothing`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(0)
        val queued = f.engine.queue

        f.store.jump(block = 7, offset = 0)

        assertEquals(queued, f.engine.queue)
        assertEquals(0, f.store.state.value.followRequest)
    }

    @Test
    fun `the Mac marks its start while it renders, and a tap meanwhile starts the clip there`() =
        runTest {
            val f = SpeechFixture(this)
            f.prefs.setSpeechEngine(SpeechPrefs.ENGINE_MAC)
            f.toggle(DOC)
            val preparing = f.store.state.value
            assertEquals(0, preparing.segment)
            assertEquals(0, preparing.speakingBlock)
            assertEquals(0, preparing.mark?.block)
            assertEquals("Results", preparing.nowSaying)

            f.store.jump(block = 1, offset = 20)
            assertEquals(2, f.store.state.value.segment)
            assertEquals(1, f.store.state.value.mark?.block)
            assertEquals(1, f.store.state.value.followRequest)

            f.store.receiveSpeech(f.requests.single().first, AUDIO, null)
            val clip = f.clips.made.single()
            assertEquals(25.0 / TOTAL * 60.0, clip.currentTime, 1e-9)
            assertTrue(clip.playing)
            assertEquals(2, f.store.state.value.segment)
        }

    @Test
    fun `a tap on a paused clip seeks to the sentence and plays`() = runTest {
        val f = SpeechFixture(this)
        f.prefs.setSpeechEngine(SpeechPrefs.ENGINE_MAC)
        f.toggle(DOC)
        f.store.receiveSpeech(f.requests.single().first, AUDIO, null)
        val clip = f.clips.made.single()
        f.store.togglePause()

        f.store.jump(block = 1, offset = 0)

        assertEquals(8.0 / TOTAL * 60.0, clip.currentTime, 1e-9)
        assertTrue(clip.playing)
        assertEquals(Mode.Speaking, f.store.state.value.mode)
        assertEquals(1, f.store.state.value.segment)
    }

    private companion object {
        const val DOC = "# Results\n\nAll tests passed. Nothing to do."
        const val TOTAL = 38.0
        val AUDIO: String = java.util.Base64.getEncoder().encodeToString("aac".toByteArray())
    }
}
