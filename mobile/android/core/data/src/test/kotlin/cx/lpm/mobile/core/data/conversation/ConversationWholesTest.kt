package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.model.ConversationPart
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationWholesTest {
    private fun cut(text: String) = ConversationDetail.Parts(
        listOf(ConversationPart("Output", ConversationPart.Style.Code, text, earlier = 9))
    )

    @Test
    fun `past eight shown whole the oldest goes back to its cut parts`() {
        val wholes = ConversationWholes()
        for (i in 1..8) assertNull(wholes.keep("$i", cut("$i")))
        assertNull("read again, it's the newest", wholes.keep("1", cut("later")))
        assertEquals("2" to cut("2"), wholes.keep("9", cut("9")))
        assertEquals("3" to cut("3"), wholes.keep("10", cut("10")))
    }
}
