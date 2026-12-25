package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MachineTroubleTest {
    private fun machine(rest: String) = RemoteMachine.parse(
        Json.parseToJsonElement("""{"slug":"mini","name":"Mac mini",$rest}""").jsonObject
    )

    private val asleep = """"trouble":{"text":"Not responding","tone":"error","step":"wake"}"""

    @Test
    fun `trouble is read as the Mac says it`() {
        assertEquals(
            MachineTrouble("Not responding", isProblem = true, step = MachineTrouble.Step.Wake),
            machine(""""state":"offline",$asleep""").trouble
        )
        assertEquals(
            MachineTrouble("Slow", isProblem = false),
            machine(""""state":"ready","trouble":{"text":"Slow","tone":"pending"}""").trouble
        )
        assertNull(
            machine(""""state":"offline","trouble":{"text":"Odd","tone":"error","step":"later"}""")
                .trouble?.step
        )
        assertNull(machine(""""state":"offline","trouble":{"tone":"error"}""").trouble)
    }

    @Test
    fun `an older Mac's offline machine stays out of the list`() {
        assertFalse(machine(""""state":"offline"""").isListed)
        assertTrue(machine(""""state":"offline",$asleep""").isListed)
        assertTrue(machine(""""state":"ready"""").isListed)
    }
}
