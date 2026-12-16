package cx.lpm.mobile.core.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The saved list as the tile and complication read it, and how long items have waited. */
class WatchGlanceTest {
    private fun item(id: String, kind: WatchKind) =
        WatchItem(id, kind, "API", "Claude", "?", date = 0, buttons = emptyList())

    private val glance = WatchGlance(
        listOf(
            item("a", WatchKind.Permission),
            item("b", WatchKind.Question),
            item("c", WatchKind.Finished)
        ),
        updated = 1_000_000
    )

    @Test
    fun promptsAndQuestionsBlockAndFinishedTurnsDont() {
        assertEquals(2, glance.blocking)
    }

    @Test
    fun aListGoesOldAfterAQuarterOfAnHour() {
        assertFalse(glance.isStale(1_000_000 + 15 * 60_000 - 1))
        assertTrue(glance.isStale(1_000_000 + 15 * 60_000))
    }

    @Test
    fun aChangedListOrAMinuteOldOneIsNews() {
        assertTrue(WatchGlance.isNews(null, glance.items, 0))
        assertTrue(WatchGlance.isNews(glance, glance.items.drop(1), 1_000_001))
        assertFalse(WatchGlance.isNews(glance, glance.items, 1_000_000 + 60_000))
        val again = glance.items.map { it.copy(asOf = 1_000_001) }
        assertFalse(WatchGlance.isNews(glance, again, 1_000_001))
        assertTrue(WatchGlance.isNews(glance, glance.items, 1_000_000 + 60_001))
    }

    @Test
    fun aWaitReadsInItsLargestWholeUnit() {
        val now = 10L * 24 * 60 * 60_000
        assertEquals("now", waitedText(now - 59_000, now))
        assertEquals("9m", waitedText(now - 9 * 60_000, now))
        assertEquals("3h", waitedText(now - (3 * 60 + 59) * 60_000L, now))
        assertEquals("2d", waitedText(now - 2 * 24 * 60 * 60_000L, now))
    }
}
