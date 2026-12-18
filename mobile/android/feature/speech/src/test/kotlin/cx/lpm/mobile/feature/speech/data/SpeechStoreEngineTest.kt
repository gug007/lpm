package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.core.data.prefs.speechPrefs
import cx.lpm.mobile.feature.speech.SpeechFixture
import cx.lpm.mobile.feature.speech.data.SpeechState.Mode
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The engine picked from a message's long press: saved, and a reading goes on in it. */
@RunWith(RobolectricTestRunner::class)
class SpeechStoreEngineTest {
    @Test
    fun `switching to the Mac mid-reading goes on from the sentence being heard`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(1)

        f.store.useEngine(SpeechPrefs.ENGINE_MAC) { reqId, text -> f.requests += reqId to text }

        assertEquals(SpeechPrefs.ENGINE_MAC, f.prefs.speechPrefs.engine)
        val s = f.store.state.value
        assertEquals("job:1", s.sourceId)
        assertEquals("Nightly tests", s.title)
        assertTrue(s.isLoading)
        assertEquals(1, s.segment)
        assertEquals("Results All tests passed. Nothing to do.", f.requests.single().second)
        assertTrue(f.engine.queue.isEmpty())
    }

    @Test
    fun `switching to the phone mid-reading speaks on in its voice`() = runTest {
        val f = SpeechFixture(this)
        f.prefs.setSpeechEngine(SpeechPrefs.ENGINE_MAC)
        f.toggle(DOC)

        f.store.useEngine(SpeechPrefs.ENGINE_DEVICE) { _, _ -> error("asked the Mac") }

        assertEquals(Mode.Speaking, f.store.state.value.mode)
        assertEquals(
            listOf("Results", "All tests passed.", "Nothing to do."),
            f.engine.queue.map { it.text }
        )
    }

    @Test
    fun `an engine picked while nothing is read is only saved`() = runTest {
        val f = SpeechFixture(this)

        f.store.useEngine(SpeechPrefs.ENGINE_MAC) { _, _ -> error("asked the Mac") }

        assertEquals(SpeechPrefs.ENGINE_MAC, f.prefs.speechPrefs.engine)
        assertEquals(Mode.Idle, f.store.state.value.mode)
    }

    @Test
    fun `picking the engine in use leaves the reading alone`() = runTest {
        val f = SpeechFixture(this)
        f.toggle(DOC)
        f.engine.start(1)
        val queued = f.engine.queue

        f.store.useEngine(SpeechPrefs.ENGINE_DEVICE) { _, _ -> error("asked the Mac") }

        assertTrue(queued === f.engine.queue)
        assertEquals(1, f.store.state.value.segment)
    }

    private companion object {
        const val DOC = "# Results\n\nAll tests passed. Nothing to do."
    }
}
