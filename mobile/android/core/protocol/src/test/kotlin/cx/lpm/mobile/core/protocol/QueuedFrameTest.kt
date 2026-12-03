package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.RefusedPrompt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private const val GONE = "That tab isn't open on the Mac any more."

class QueuedFrameTest {
    @Test
    fun readsTheListAndAPromptTheMacWouldNotQueue() {
        val list = decodeInbound(
            """{"t":"queued","rev":4,"ok":true,"items":[""" +
                """{"id":"a","project":"app","tabKey":"k1","text":"Bump the version","at":1},{"text":"x"}]}"""
        ) as QueuedList
        assertEquals(4, list.rev)
        assertNull(list.refused)
        assertEquals("k1", list.items.single().tabKey)

        val refused = decodeInbound(
            """{"t":"queued","rev":5,"ok":false,"error":"$GONE",""" +
                """"terminalId":"lpm-3","text":"Run the tests","items":[]}"""
        ) as QueuedList
        assertEquals(RefusedPrompt("lpm-3", "Run the tests", GONE), refused.refused)
    }
}
