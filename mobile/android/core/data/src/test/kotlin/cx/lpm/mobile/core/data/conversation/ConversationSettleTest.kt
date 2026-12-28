package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationUpdate
import org.junit.Assert.assertEquals
import org.junit.Test

/** Which prompts sent from the phone its chat takes for the ones the agent wrote down. */
class ConversationSettleTest {
    private val photo = "/tmp/lpm-upload-ab/IMG_1.jpg"

    @Test
    fun `a prompt with a picture leaves once a whole list brings it`() {
        val empty = ConversationList(loaded = true, sending = listOf(sent("look at this $photo")))
        val first = arrayOf(prompt("a", "look at this"), text("b"))
        assertEquals(emptyList<String>(), empty.sentAgain(*first))

        val next = ConversationList(
            items = first.toList(),
            loaded = true,
            sending = listOf(sent("and this one? $photo"), sent("later"))
        )
        assertEquals(listOf("later"), next.sentAgain(*first, prompt("c", "and this one?")))
    }

    @Test
    fun `a prompt in other words takes the oldest only past what was known`() {
        val new = ConversationList(loaded = true, sending = listOf(sent("start")))
        assertEquals(emptyList<String>(), new.sentAgain(prompt("a", "start, reworded")))

        val known = ConversationList(
            items = listOf(text("a")),
            loaded = true,
            sending = listOf(sent("next"))
        )
        assertEquals(emptyList<String>(), known.sentAgain(text("a"), prompt("b", "next, reworded")))

        // Nothing says these came after it.
        val unread = ConversationList(sending = listOf(sent("start")))
        assertEquals(listOf("start"), unread.sentAgain(prompt("old", "earlier")))
        assertEquals(listOf("next"), known.sentAgain(prompt("x", "other")))
    }

    @Test
    fun `a shell command leaves however its mark is spaced`() {
        val list = ConversationList(
            items = listOf(text("a")),
            sending = listOf(sent("!sleep 5 && echo hi"))
        )
        assertEquals(emptyList<String>(), list.sentAgain(prompt("b", "! sleep 5 && echo hi")))
    }

    @Test
    fun `a failed prompt stays until its own words land`() {
        val failed = sent("please keep this").copy(failed = true)
        val alone = listOf(failed).settled(listOf(prompt("a", "hello")), inOrder = true)
        assertEquals(listOf("please keep this"), alone.map { it.text })

        val both = listOf(failed, sent("next"))
        val own = both.settled(listOf(prompt("b", "please keep this")), inOrder = true)
        assertEquals(listOf("next"), own.map { it.text })

        val twice = listOf(failed, sent("please keep this"))
        val again = twice.settled(listOf(prompt("c", "please keep this")), inOrder = true)
        assertEquals(listOf(failed), again)
    }

    private fun sent(text: String) = PendingPrompt(text, text)

    private fun prompt(id: String, text: String) = ConversationItem(id, Kind.Prompt(text, 0))

    private fun text(id: String) = ConversationItem(id, Kind.Text("words"))

    private fun ConversationList.sentAgain(vararg items: ConversationItem) =
        with(ConversationUpdate("t", reset = true, items.toList(), more = false, error = null))
            .sending.map { it.text }
}
