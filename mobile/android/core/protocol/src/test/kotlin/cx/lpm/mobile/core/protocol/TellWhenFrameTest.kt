package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TellWhenWait
import cx.lpm.mobile.core.model.TerminalRun
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * `tellWhen`, `tellWhenCancel`, `tellWhenList`, `tellWhens`, `terminalRun` and
 * `tellWhenDone` (PROTOCOL.md, Tell me when it finishes).
 */
class TellWhenFrameTest {
    @Test
    fun askingNamesTheCommandOrTheAction() {
        assertFrame(
            """{ "t": "tellWhen", "project": "web", "terminal": "web-1", "run": "7-1" }""",
            Wire.tellWhen("web", "web-1", "7-1")
        )
        assertFrame(
            """{ "t": "tellWhen", "project": "web", "runId": "r", "label": "Deploy" }""",
            Wire.tellWhenAction("web", "r", "Deploy")
        )
        assertFrame(
            """{ "t": "tellWhenCancel", "terminal": "web-1" }""",
            Wire.tellWhenCancel("web-1")
        )
        assertFrame("""{ "t": "tellWhenCancel", "runId": "r" }""", Wire.tellWhenCancelAction("r"))
        assertFrame("""{ "t": "tellWhenList" }""", Wire.tellWhenList())
    }

    @Test
    fun whatRunsInATerminalIsRead() {
        assertEquals(
            TerminalRunFrame("web-1", TerminalRun("7-1", "npm test", 1_793_300_000_000)),
            decode<TerminalRunFrame>(
                """{ "t": "terminalRun", "id": "web-1", "run":
                     { "run": "7-1", "name": "npm test", "startedAt": 1793300000000 } }"""
            )
        )
        assertEquals(
            TerminalRun("7-2", ""),
            decode<TerminalRunFrame>(
                """{ "t": "terminalRun", "id": "web-1", "run": { "run": "7-2", "name": "" } }"""
            ).run
        )
        assertNull(
            decode<TerminalRunFrame>("""{ "t": "terminalRun", "id": "web-1", "run": null }""").run
        )
    }

    @Test
    fun theListNamesTerminalsAndActions() {
        val list = decode<TellWhenList>(
            """{ "t": "tellWhens", "waits": [
                 { "project": "web", "name": "npm test", "terminal": "web-1" },
                 { "project": "web", "name": "Deploy", "runId": "r" }, { "project": "web" } ] }"""
        )
        assertEquals(
            listOf(TellWhenWait("web-1", "web", "npm test"), TellWhenWait("r", "web", "Deploy")),
            list.waits
        )
    }

    @Test
    fun theAnswerSaysWhenItWasOverAlready() {
        assertEquals(
            TellWhenAnswer("web-1", over = "npm test succeeded after 5s.", error = null),
            decode<TellWhenAnswer>(
                """{ "t": "tellWhen", "ok": true, "terminal": "web-1", "over": true,
                     "body": "npm test succeeded after 5s." }"""
            )
        )
        assertEquals(
            TellWhenAnswer("r", over = null, error = null),
            decode<TellWhenAnswer>("""{ "t": "tellWhen", "ok": true, "runId": "r" }""")
        )
        assertEquals(
            TellWhenAnswer("r", over = null, error = "That action is already over."),
            decode<TellWhenAnswer>(
                """{ "t": "tellWhen", "ok": false, "runId": "r",
                     "error": "That action is already over." }"""
            )
        )
    }

    @Test
    fun theNewsOpensTheTabWhileThereIsOne() {
        fun news(target: String, tab: Boolean) = decode<TellWhenDone>(
            """{ "t": "tellWhenDone", "project": "web", $target, "title": "Web",
                 "body": "It finished.", "ts": 1, "tab": $tab }"""
        ).news
        assertEquals("web-1", news(""""terminal": "web-1"""", true).terminalId)
        assertNull(news(""""terminal": "web-1"""", false).terminalId)
        assertEquals("web-1", news(""""terminal": "web-1"""", false).id)
        assertEquals("r", news(""""runId": "r"""", false).id)
        assertNull(news(""""runId": "r"""", false).terminalId)
    }
}
