package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** iOS `PromptPiecesTests.testAQuoteFindsTheReplyItCameFrom`. */
class ConversationQuoteSourceTest {
    private val items = listOf(
        ConversationItem("r1", Kind.Text("The migration **drops** the table first.")),
        ConversationItem("p1", Kind.Prompt("> The migration drops the table first.\n\nSafe?", 0))
    )

    @Test
    fun `a quote finds the reply it came from`() {
        val quote = "The migration drops the table first."
        assertEquals("r1", ConversationQuoteSource.find(quote, "p1", items, "Claude")?.id)
        assertNull(ConversationQuoteSource.find("Something else", "p1", items, "Claude"))
    }

    @Test
    fun `only replies before the prompt count`() {
        val later = items + ConversationItem("r2", Kind.Text("Something else entirely"))
        assertNull(ConversationQuoteSource.find("Something else", "p1", later, "Claude"))
    }
}
