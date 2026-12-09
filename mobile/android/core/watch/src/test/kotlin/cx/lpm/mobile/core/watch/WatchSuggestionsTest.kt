package cx.lpm.mobile.core.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The words a written answer offers, and what the watch keeps of what was said. */
class WatchSuggestionsTest {
    private val reply = WatchButton(
        "reply",
        "Reply",
        written = true,
        suggestions = WatchSuggestions.reply
    )

    @Test
    fun recentAnswersComeFirstAndAreNotOfferedTwice() {
        assertEquals(
            listOf(
                WatchChip("Ship it", recent = true),
                WatchChip("Run the tests", recent = true),
                WatchChip("Continue", recent = false),
                WatchChip("Looks good, commit it", recent = false),
                WatchChip("Explain the change", recent = false)
            ),
            chips(reply, listOf("Ship it", "Run the tests"))
        )
    }

    @Test
    fun aQuestionsOwnTextBoxOffersNoRecentAnswer() {
        val input = WatchButton("input:k", "Type something…", written = true)
        assertEquals(emptyList<WatchChip>(), chips(input, listOf("Ship it")))
    }

    @Test
    fun theLastThreeThingsSaidAreKeptNewestFirst() {
        assertEquals(listOf("d", "a", "b"), WatchRecents.noted("d", listOf("a", "b", "c")))
        assertEquals(listOf("b", "a", "c"), WatchRecents.noted("b", listOf("a", "b", "c")))
        val talks = listOf(TalkRecent("start claude", "sparkle"))
        assertEquals(
            listOf(TalkRecent("start claude", "paperplane")),
            WatchRecents.noted(TalkRecent("start claude", "paperplane"), talks) { a, b ->
                a.text == b.text
            }
        )
    }

    @Test
    fun repliesAndInsteadAreKeptApartAndQuestionsNot() {
        assertEquals("recentReplies", WatchRecents.key(WatchKind.Finished))
        assertEquals("recentInstead", WatchRecents.key(WatchKind.Permission))
        assertNull(WatchRecents.key(WatchKind.Question))
    }
}
