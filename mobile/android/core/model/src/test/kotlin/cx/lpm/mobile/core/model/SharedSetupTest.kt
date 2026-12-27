package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SharedSetupTest {
    private fun start(reply: String): SharedStart? =
        SharedStart.parse(Json.parseToJsonElement(reply).jsonObject)

    @Test
    fun readsTheSetupAndWhatItLeavesOut() = assertEquals(
        SharedStart(SharedSetup("a", listOf(SharedSetup.LeftOut("web", listOf("KEY"))))),
        start(
            """{"setup":{"yaml":"a","leftOut":[{"owner":"web","names":["KEY"]},
                {"owner":"api","names":[]}]}}"""
        )
    )

    @Test
    fun tellsNothingToCopyFromAMacThatDoesntSay() {
        assertEquals(SharedStart(null), start("""{"setup":null}"""))
        assertNull(start("{}"))
    }
}
