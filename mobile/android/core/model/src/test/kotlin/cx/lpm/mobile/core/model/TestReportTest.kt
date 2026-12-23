package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TestReportTest {
    private fun output(json: String): ActionBgOutput =
        ActionBgOutput.parse(Json.parseToJsonElement(json).jsonObject)!!

    private val failed = """
        {"runId":"r","running":false,"success":false,"error":"exit status 1: 1 failed",
         "cwd":"/work/shop/web",
         "tests":{"failedLabel":"1 failed, 1 not run","passedLabel":"4 passed",
          "failures":[{"name":"cart > adds","file":"src/cart.test.ts","line":12,"message":"no"},
                      {"name":"src/pay.test.ts","file":"src/pay.test.ts","message":"no such module",
                       "tag":"Not run"}],
          "passes":[{"name":"src/list.test.ts","count":4}],"passesNote":"Some more"}}
    """

    @Test
    fun readsWhatTheMacSends() {
        val run = output(failed)
        val report = run.tests!!
        assertEquals("1 failed, 1 not run", report.failedLabel)
        assertEquals("4 passed", report.passedLabel)
        assertEquals(
            listOf(TestReport.Tab.Failed, TestReport.Tab.Passed, TestReport.Tab.Output),
            report.tabs
        )
        assertEquals(
            listOf("src/cart.test.ts:12", "src/pay.test.ts"),
            report.failures.map { it.place }
        )
        assertEquals(listOf("", "Not run"), report.failures.map { it.tag })
        assertEquals(listOf(TestReport.Pass("src/list.test.ts", 4)), report.passes)
        assertEquals("Some more", report.passesNote)
        assertEquals(TestReport.Tab.Failed, report.openingTab(success = false))
        assertEquals(
            listOf("/work/shop/web/src/cart.test.ts", "src/cart.test.ts"),
            report.failures[0].paths(run.cwd)
        )
        assertEquals(listOf("src/cart.test.ts"), report.failures[0].paths(""))
    }

    @Test
    fun opensOnWhatTellsMost() {
        val report = output(
            """{"running":false,"tests":{"failedLabel":"","passedLabel":"4 passed",
                "failures":[],"passes":[{"name":"a"}]}}"""
        ).tests!!
        assertEquals(listOf(TestReport.Tab.Passed, TestReport.Tab.Output), report.tabs)
        assertEquals(TestReport.Tab.Passed, report.openingTab(success = true))
        assertEquals(TestReport.Tab.Output, report.openingTab(success = false))
    }

    @Test
    fun hasNoReportWithoutOneOrWhileItRuns() {
        assertNull(output("""{"running":false,"tests":null}""").tests)
        assertNull(output("""{"running":false}""").tests)
        assertNull(output(failed.replace("\"running\":false", "\"running\":true")).tests)
    }
}
