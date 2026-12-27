package cx.lpm.mobile.core.data.prefs

import cx.lpm.mobile.core.data.testing.InMemoryDataStore
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/** The desktop's conversation/videoPlace.test.ts. */
class VideoPlacesTest {
    private fun TestScope.prefs() = AppPreferences(InMemoryDataStore(), backgroundScope)

    @Test
    fun `goes on from where a video was left, next time too`() = runTest {
        val prefs = prefs()
        VideoPlaces(prefs).keep("/m/v.mp4", 17.4, 48.0, settled = true)
        assertEquals(17.4, VideoPlaces(prefs).place("/m/v.mp4"), 0.0)
        assertEquals(0.0, VideoPlaces(prefs).place("/m/other.mp4"), 0.0)
    }

    @Test
    fun `one barely started or finished starts over`() = runTest {
        val prefs = prefs()
        val places = VideoPlaces(prefs)
        places.keep("/m/v.mp4", 2.0, 48.0, settled = true)
        assertEquals(0.0, places.place("/m/v.mp4"), 0.0)
        places.keep("/m/v.mp4", 20.0, 48.0, settled = true)
        places.keep("/m/v.mp4", 46.0, 48.0, settled = true)
        assertEquals(0.0, places.place("/m/v.mp4"), 0.0)
        assertEquals(0.0, VideoPlaces(prefs).place("/m/v.mp4"), 0.0)
    }

    @Test
    fun `a playing one is written down every few seconds`() = runTest {
        val places = VideoPlaces(prefs())
        places.keep("/m/v.mp4", 10.0, 48.0)
        places.keep("/m/v.mp4", 12.0, 48.0)
        assertEquals(10.0, places.place("/m/v.mp4"), 0.0)
        places.keep("/m/v.mp4", 15.0, 48.0)
        assertEquals(15.0, places.place("/m/v.mp4"), 0.0)
        places.keep("/m/v.mp4", 16.0, 48.0, settled = true)
        assertEquals(16.0, places.place("/m/v.mp4"), 0.0)
    }

    @Test
    fun `keeps the latest`() = runTest {
        val places = VideoPlaces(prefs())
        for (i in 0..100) places.keep("/m/$i.mp4", 10.0, 48.0, settled = true)
        assertEquals(0.0, places.place("/m/0.mp4"), 0.0)
        assertEquals(10.0, places.place("/m/100.mp4"), 0.0)
    }
}
