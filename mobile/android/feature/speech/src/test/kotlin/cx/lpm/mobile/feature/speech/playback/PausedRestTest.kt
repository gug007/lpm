package cx.lpm.mobile.feature.speech.playback

import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PausedRestTest {
    private val scope = TestScope()
    private var rests = 0
    private val rest = PausedRest(scope, 10.minutes) { rests++ }

    private val paused = NowPlayingInfo("Reply", "web", playing = false)

    private fun after(minutes: Int) {
        scope.advanceTimeBy(minutes.minutes)
        scope.runCurrent()
    }

    @Test
    fun `reading paused for ten minutes lets go of the foreground once`() {
        rest.follow(paused, foreground = true, listensAway = false)
        after(9)
        assertEquals(0, rests)
        after(1)
        assertEquals(1, rests)
        after(60)
        assertEquals(1, rests)
    }

    @Test
    fun `playing again before then keeps it`() {
        rest.follow(paused, foreground = true, listensAway = false)
        after(9)
        rest.follow(paused.copy(playing = true), foreground = true, listensAway = false)
        after(30)
        assertEquals(0, rests)
    }

    @Test
    fun `a change while paused starts the ten minutes again`() {
        rest.follow(paused, foreground = true, listensAway = false)
        after(9)
        rest.follow(paused.copy(title = "Next"), foreground = true, listensAway = false)
        after(9)
        assertEquals(0, rests)
        after(1)
        assertEquals(1, rests)
    }

    @Test
    fun `catch up holding the microphone stays in the foreground`() {
        val catchUp = paused.copy(replies = true)
        rest.follow(catchUp, foreground = true, listensAway = true)
        after(60)
        assertEquals(0, rests)
        rest.follow(catchUp, foreground = true, listensAway = false)
        after(10)
        assertEquals(1, rests)
    }

    @Test
    fun `a call holding the audio, after which reading carries on, stays in the foreground`() {
        rest.follow(paused.copy(resumes = true), foreground = true, listensAway = false)
        after(60)
        assertEquals(0, rests)
    }

    @Test
    fun `nothing to let go of out of the foreground, or once stopped`() {
        rest.follow(paused, foreground = false, listensAway = false)
        after(10)
        rest.follow(paused, foreground = true, listensAway = false)
        rest.cancel()
        after(10)
        assertEquals(0, rests)
    }
}
