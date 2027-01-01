package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TabCommandTest {
    private fun ran(json: String): TabCommand? = TerminalInfo.parse(
        Json.parseToJsonElement("""{"id":"api-1","ran":$json}""").jsonObject
    ).ran

    @Test
    fun aRunningCommandCountsFromItsStart() {
        val ran = ran("""{"line":"go test ./...","since":5}""")
        assertEquals(TabCommand("go test ./...", since = 5), ran)
        assertNull(ran?.end)
        assertEquals(5L, ran?.countsFrom)
    }

    @Test
    fun anEndedOneSaysHowAndWhen() {
        fun end(code: Int) = ran("""{"line":"make","code":$code,"at":9}""")
        assertEquals(TabCommand.End.Passed, end(0)?.end)
        assertEquals(TabCommand.End.Failed, end(2)?.end)
        assertEquals(TabCommand.End.Stopped, end(130)?.end)
        assertEquals(9L, end(0)?.countsFrom)
    }

    @Test
    fun aTabThatRanNothingHasNone() {
        assertNull(TerminalInfo.parse(Json.parseToJsonElement("""{"id":"a"}""").jsonObject).ran)
    }
}
