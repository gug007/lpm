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
        assertTrue(WatchGlance.isNews(null, glance))
        val soon = glance.copy(updated = 1_000_001)
        assertTrue(WatchGlance.isNews(glance, soon.copy(items = glance.items.drop(1))))
        assertFalse(WatchGlance.isNews(glance, glance.copy(updated = 1_000_000 + 60_000)))
        val again = glance.items.map { it.copy(asOf = 1_000_001) }
        assertFalse(WatchGlance.isNews(glance, soon.copy(items = again)))
        assertTrue(WatchGlance.isNews(glance, glance.copy(updated = 1_000_000 + 60_001)))
    }

    @Test
    fun aPhoneThatGainedOrLostItsMacIsNews() {
        val none = WatchGlance(emptyList(), updated = 1_000_000, noMac = true)
        assertTrue(WatchGlance.isNews(none, WatchGlance(emptyList(), updated = 1_000_001)))
        assertFalse(WatchGlance.isNews(none, none.copy(updated = 1_000_001)))
    }

    @Test
    fun anItemWhoseQuestionChangedHasNothingLeftToPress() {
        val allow = WatchButton("allow", "Allow")
        val shown = item("a", WatchKind.Permission)
            .copy(buttons = listOf(allow), asked = WatchQuestion("d1", 42))
        val same = WatchGlance(listOf(shown.copy(asOf = 9)), updated = 1)
        assertFalse(same.asksAnother(shown))
        assertTrue(same.offers(shown, allow))
        for (asked in listOf(WatchQuestion("d2", 42), WatchQuestion("d1", 50))) {
            val next = WatchGlance(listOf(shown.copy(asked = asked)), updated = 1)
            assertTrue(next.asksAnother(shown))
            assertFalse(next.offers(shown, allow))
        }
    }

    @Test
    fun anItemThatAsksNothingTheWatchKnowsOfStays() {
        val shown = item("a", WatchKind.Question).copy(asked = WatchQuestion("d1", 42))
        val older = shown.copy(asked = null)
        assertFalse(WatchGlance(listOf(shown), updated = 1).asksAnother(older))
        assertFalse(WatchGlance(listOf(older), updated = 1).asksAnother(shown))
        assertFalse(WatchGlance(emptyList(), updated = 1).asksAnother(shown))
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
