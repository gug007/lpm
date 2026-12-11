package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.dictation.DictationPhase
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.data.prefs.setSpeechEngine
import cx.lpm.mobile.feature.speech.data.SpeechRemote
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class CatchUpStoreTest {
    private fun TestScope.pass(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    @Test
    fun `it reads each reply in turn and marks them read`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.start()
        pass()
        assertEquals(listOf("Fix CI a, in storefront.", "All 23 tests pass."), f.voice)
        assertEquals("Catch up · 1 of 2", f.speech.nowPlaying.info?.subtitle)

        f.finishSpeaking()
        assertEquals(CatchUpPhase.Gap, f.state.phase)
        assertEquals(listOf("a"), f.source.read)
        assertTrue("the audio stays with it between readings", f.speech.audio.active)

        pass(1_300)
        assertEquals(1, f.state.index)
        assertEquals("Fix CI b, in storefront.", f.voice.first())
        f.finishSpeaking()
        pass(1_300)
        assertEquals(CatchUpPhase.Finished, f.state.phase)
        assertFalse(f.state.leftSome)
        assertEquals(listOf("You're all caught up."), f.voice)
        f.finishSpeaking()
        assertFalse(f.speech.audio.active)
        assertNull(f.speech.nowPlaying.info)
    }

    @Test
    fun `a skipped reply stays unread`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.start()
        f.store.remote(SpeechRemote.Next)
        assertEquals(1, f.state.index)
        f.store.skip()
        assertEquals(CatchUpPhase.Finished, f.state.phase)
        assertTrue(f.state.leftSome)
        assertTrue(f.source.read.isEmpty())
    }

    @Test
    fun `what was heard while the Mac was away is marked once it's back, even after closing`() =
        runTest {
            val f = CatchUpFixture(this, "a")
            f.start()
            pass()
            f.source.unread.value = null
            pass()
            f.finishSpeaking()
            f.store.close()
            assertTrue(f.source.read.isEmpty())
            f.source.unread.value = f.items
            pass()
            assertEquals(listOf("a"), f.source.read)
        }

    @Test
    fun `play after a reply listens, reads the words back and sends them`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.around.headphones = true
        f.start()
        f.finishSpeaking()
        assertEquals(listOf("Press play to reply."), f.voice)
        f.finishSpeaking()
        f.store.remote(SpeechRemote.Play)
        assertEquals(CatchUpPhase.Listening, f.state.phase)
        assertEquals("Replying to Fix CI a", f.speech.nowPlaying.info?.title)

        f.store.remote(SpeechRemote.Toggle)
        assertTrue(f.take.stopped)
        f.take.words("Ship it")
        assertEquals(listOf("You said: Ship it. Press play to cancel."), f.voice)
        assertEquals(CatchUpPhase.Reviewing, f.state.phase)
        f.finishSpeaking()
        assertEquals(CatchUpPhase.Sending, f.state.phase)
        pass(1_000)
        // No Mac is saved here, so it's said why it didn't go and the words are kept.
        assertEquals("Not sent: This Mac isn't on this phone any more.", f.state.failure)
        assertEquals("Ship it", f.state.draft)
        assertEquals(CatchUpPhase.Reviewing, f.state.phase)
    }

    @Test
    fun `play while the words are read back cancels them`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.around.headphones = true
        f.start()
        f.finishSpeaking()
        f.store.remote(SpeechRemote.Play)
        f.store.remote(SpeechRemote.Play)
        f.take.words("Ship it")
        f.store.remote(SpeechRemote.Play)
        assertEquals(listOf("Reply canceled."), f.voice)
        assertEquals(CatchUpPhase.Gap, f.state.phase)
        assertFalse(f.state.hasDraft)
        f.finishSpeaking()
        pass(4_100)
        assertEquals(1, f.state.index)
    }

    @Test
    fun `behind the lock screen without headphones it asks for lpm to be opened`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.around.away = true
        f.start()
        f.finishSpeaking()
        f.finishSpeaking()
        f.store.remote(SpeechRemote.Play)
        assertEquals(listOf("Open lpm to reply, or press play to go on."), f.voice)
        assertEquals(DictationPhase.Idle, f.dictation.state.value.phase)
        f.finishSpeaking()
        assertEquals("Open lpm to reply", f.speech.nowPlaying.info?.title)
        pass(60_000)
        assertEquals("it waits", 0, f.state.index)
        assertTrue(f.store.takeReplyOnOpen())
        assertFalse(f.store.takeReplyOnOpen())
        f.store.remote(SpeechRemote.Play)
        assertEquals("play goes on", 1, f.state.index)
    }

    @Test
    fun `a microphone that won't open behind the lock screen asks for lpm to be opened`() =
        runTest {
            val f = CatchUpFixture(this, "a")
            f.around.away = true
            f.around.mayListenAway = true
            f.take.refuse = DictationFailure.Unavailable
            f.start()
            f.finishSpeaking()
            f.store.remote(SpeechRemote.Play)
            assertEquals(listOf("Open lpm to reply, or press play to go on."), f.voice)
            assertEquals(CatchUpPhase.Gap, f.state.phase)
        }

    @Test
    fun `a reply from the screen waits for Send, and cancel goes back to the reading`() = runTest {
        val f = CatchUpFixture(this, "a")
        f.start()
        f.speech.engine.start(1)
        f.store.reply()
        assertEquals(CatchUpPhase.Listening, f.state.phase)
        f.take.words("Ship it")
        assertEquals(CatchUpPhase.Reviewing, f.state.phase)
        assertTrue("nothing is read back", f.voice.isEmpty())
        f.store.cancelReply()
        assertEquals(CatchUpPhase.Reading, f.state.phase)
        assertEquals("from where it cut in", listOf("All 23 tests pass."), f.voice)
        assertFalse(f.state.hasDraft)
    }

    @Test
    fun `dismissing a refused microphone leaves the reading alone`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.start()
        f.dictation.refuse(CatchUpStore.OWNER)
        f.store.cancelTake()
        assertNull(f.dictation.state.value.failure(CatchUpStore.OWNER))
        assertEquals(0, f.state.index)
        assertEquals(CatchUpPhase.Reading, f.state.phase)
    }

    @Test
    fun `unplugged headphones between replies wait for play`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.start()
        f.finishSpeaking()
        f.store.onSpeechInterrupted()
        pass(10_000)
        assertEquals(0, f.state.index)
        f.store.remote(SpeechRemote.Play)
        assertEquals(1, f.state.index)
        assertEquals(CatchUpPhase.Reading, f.state.phase)
    }

    @Test
    fun `the phone's voice takes over when the Mac makes no audio`() = runTest {
        val f = CatchUpFixture(this, "a", "b")
        f.speech.prefs.setSpeechEngine(SpeechPrefs.ENGINE_MAC)
        f.start()
        assertEquals(1, f.source.requests.size)
        assertTrue(f.voice.isEmpty())
        pass(20_100)
        assertEquals("Fix CI a, in storefront.", f.voice.first())
        f.store.skip()
        assertEquals("the Mac isn't asked again", 1, f.source.requests.size)
        assertEquals("Fix CI b, in storefront.", f.voice.first())
    }

    @Test
    fun `listening to another message ends it`() = runTest {
        val f = CatchUpFixture(this, "a")
        f.start()
        f.speech.toggle("Something else.")
        assertFalse(f.state.open)
        assertEquals("job:1", f.speech.store.state.value.sourceId)
        f.speech.store.stop()
        assertNull(f.speech.nowPlaying.info)
    }

    @Test
    fun `stop on the lock screen closes it`() = runTest {
        val f = CatchUpFixture(this, "a")
        f.start()
        f.speech.store.remote(SpeechRemote.Stop)
        assertFalse(f.state.open)
        assertNull(f.speech.nowPlaying.info)
        assertFalse(f.speech.audio.active)
    }
}
