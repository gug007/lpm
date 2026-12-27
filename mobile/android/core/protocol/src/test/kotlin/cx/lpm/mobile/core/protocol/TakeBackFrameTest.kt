package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TakenBack
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TakeBackFrameTest {
    @Test
    fun aMessageIsAskedBackByItsPlaceInTheQueue() {
        assertFrame(
            """{"t":"takeBack","project":"api","terminalId":"t-1","queued":["One","Two"],"at":1,
                "reqId":"r"}""",
            Wire.takeBack("api", "t-1", listOf("One", "Two"), 1, "r")
        )
    }

    @Test
    fun theReplySaysWhatBecameOfIt() {
        fun reply(rest: String) = decode<TakeBackReply>("""{"t":"takeBack","reqId":"r",$rest}""")
        for (taken in TakenBack.entries) {
            val reply = reply(""""ok":true,"taken":"${taken.id}"""")
            assertEquals(taken, reply.taken)
            assertNull(reply.error)
        }
        assertEquals("Gone", reply(""""ok":false,"error":"Gone"""").error)
        assertEquals("The Mac couldn't take it back.", reply(""""ok":false""").error)
        assertNull(reply(""""ok":true,"taken":"other"""").taken)
    }

    @Test
    fun aStepsPartsCanBeAskedForWhole() {
        assertFrame(
            """{"t":"conversationDetail","id":"t-1","project":"api","item":"e-1",
                "reqId":"r","whole":true}""",
            Wire.conversationDetail("t-1", "api", "e-1", "r", whole = true)
        )
    }
}
