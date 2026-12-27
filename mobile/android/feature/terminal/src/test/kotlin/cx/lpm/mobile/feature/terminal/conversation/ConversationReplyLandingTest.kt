package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's useConversationScroll.test.ts, on the reply a turn ends with. */
class ConversationReplyLandingTest {
    private val landing = ConversationReplyLanding()
    private val ask = ConversationItem("p1", Kind.Prompt("Fix it", 0))
    private val reply = ConversationItem("t1", Kind.Text("Fixed."))

    private fun read(last: ConversationItem?, live: Boolean, loaded: Boolean = true) =
        landing.read(last, live, loaded)

    @Test
    fun `lands on the reply once, as its turn ends`() {
        assertNull(read(ask, live = true))
        assertNull("still being written", read(reply, live = true))
        assertEquals("t1", read(reply, live = false))
        assertNull(read(reply, live = false))
    }

    @Test
    fun `not on what the chat opens on`() {
        assertNull(read(null, live = false, loaded = false))
        assertNull(read(reply, live = false))
        assertNull(read(reply, live = false))
    }

    @Test
    fun `not on a turn that ends with something else, but on the next reply`() {
        assertNull(read(ask, live = true))
        assertNull(read(ConversationItem("n", Kind.Notice("Interrupted")), live = false))
        assertNull(read(ask.copy(id = "p2"), live = true))
        assertEquals("t2", read(reply.copy(id = "t2"), live = false))
    }
}
