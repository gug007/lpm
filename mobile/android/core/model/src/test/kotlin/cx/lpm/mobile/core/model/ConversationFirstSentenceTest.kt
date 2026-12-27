package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

/** The desktop's firstSentence cases, for what an agent found. */
class ConversationFirstSentenceTest {
    @Test
    fun `starts past the headings and ends at the first full stop`() {
        assertEquals(
            "Three of 318 links are broken, all in deploy",
            firstSentence(
                "# Results\n\n**Three of 318** links are broken, all in `deploy`. The rest work."
            )
        )
        assertEquals(
            "I checked all the pages",
            firstSentence("I checked all the\npages. Fine.")
        )
        assertEquals("Does it work?", firstSentence("Does it work? Yes."))
    }

    @Test
    fun `a line that leads up to the next gives way to it`() {
        assertEquals(
            "Seven screenshots show the old sidebar",
            firstSentence(
                "Here is what I found:\n\n- Seven screenshots show the old sidebar\n- Two are missing"
            )
        )
        assertEquals("Files to change:", firstSentence("Files to change:"))
    }

    @Test
    fun `a stop inside a name or a number ends nothing`() {
        assertEquals(
            "Uses v1.2 of the client, e.g. in deploy.ts",
            firstSentence("Uses v1.2 of the client, e.g. in deploy.ts. Update it.")
        )
    }

    @Test
    fun `tables and code say nothing`() {
        assertEquals(
            "All done…",
            firstSentence("| A | B |\n|---|---|\n| 1 | 2 |\n\nAll done…")
        )
        assertEquals("", firstSentence("```\nnpm test\n```"))
        assertEquals("", firstSentence(""))
    }
}
