package cx.lpm.mobile.feature.speech.playback

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class ServiceNowPlayingTest {
    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val nowPlaying = ServiceNowPlaying(app)
    private val reading = NowPlayingInfo("Reply", "web", playing = true)

    private fun started(): String? = shadowOf(app).nextStartedService?.component?.className

    @Test
    fun `the first reading starts the service and later changes only update it`() {
        nowPlaying.update(reading)
        assertEquals(SpeechPlaybackService::class.java.name, started())
        nowPlaying.serviceUp = true
        nowPlaying.update(reading.copy(playing = false))
        assertNull(started())
    }

    @Test
    fun `a change after Android stopped a resting service starts it again`() {
        nowPlaying.update(reading.copy(playing = false))
        started()
        nowPlaying.update(reading)
        assertEquals(SpeechPlaybackService::class.java.name, started())
    }
}
