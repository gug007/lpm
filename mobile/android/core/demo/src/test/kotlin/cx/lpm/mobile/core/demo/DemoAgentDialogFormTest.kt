package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoAgentDialogFormTest {
    private fun DemoHarness.read(): Dict =
        request("agentDialog", "project" to "storefront", "terminalId" to TERMINAL)
            .single("agentDialog")

    private fun DemoHarness.answer(read: Dict, vararg fields: Pair<String, Any?>): Dict {
        val base = mapOf(
            "project" to "storefront",
            "terminalId" to TERMINAL,
            "key" to read["key"],
            "ts" to read["ts"],
            "dialog" to read.dict("dialog")?.get("id"),
            "reqId" to "f-1"
        ) + fields
        return exchange(0.3, "answerAgent", *base.toList().toTypedArray()).single("answerAgent")
    }

    private fun DemoHarness.pick(read: Dict, option: String) =
        answer(read, "action" to "pick", "option" to option)

    private fun DemoHarness.act(read: Dict, vararg form: Pair<String, Any?>) =
        answer(read, "action" to "form", "form" to mapOf(*form))

    /** What Claude last said in the terminal, without its styling. */
    private fun DemoHarness.said(): String =
        pushed.last { it.t == "o" }.frame.string("d").orEmpty().replace(styling, "")

    private fun rule(start: Char, end: Char) = "$start${"─".repeat(16)}$end"

    private val styling = Regex("\u001B\\[[0-9;]*m")

    /** The sample turn, then "Yes, update it": Claude says so and asks the form. */
    private fun DemoHarness.form(): Dict {
        send("sub", "id" to TERMINAL)
        advance(37.5)
        val badge = read()
        assertEquals(true, badge.sub("dialog").dictList("options")[0]["selected"])
        assertEquals(true, pick(badge, "1")["ok"])
        advance(1.1)
        assertTrue(said().contains("A few questions about the badge first."))
        clear()
        return read()
    }

    private fun Dict.dialog(): Dict = sub("dialog")

    private fun Dict.current(): Int =
        dialog().dictList("tabs").indexOfFirst { it["current"] == true }

    private fun Dict.selected(): Int =
        dialog().dictList("options").indexOfFirst { it["selected"] == true }

    @Test
    fun yesToTheCartBadgeAsksAFormOfThreeQuestions() = runTest {
        val dialog = DemoHarness(this).form().dialog()
        assertEquals("demo-badge-form-0-000", dialog.string("id"))
        assertEquals("How should the cart badge show the checkout step?", dialog.string("question"))
        assertEquals(
            listOf(
                mapOf("label" to "Badge", "done" to false, "current" to true),
                mapOf("label" to "Placement", "done" to false, "current" to false),
                mapOf("label" to "Motion", "done" to false, "current" to false),
                mapOf("label" to "Submit", "done" to true, "current" to false)
            ),
            dialog.dictList("tabs")
        )
        assertEquals(
            mapOf(
                "key" to "1",
                "label" to "Item count",
                "description" to "The number of items, as it does now",
                "typed" to false,
                "selected" to true
            ),
            dialog.dictList("options")[0]
        )
        assertEquals(
            listOf(
                rule('┌', '┐'),
                "│ Cart       (3) │",
                rule('└', '┘'),
                "",
                "3 items · \$84.00"
            ),
            dialog.strings("preview")
        )
        assertEquals("", dialog.string("note"))
    }

    @Test
    fun aMoveRingsTheNextAnswerAndShowsItsPreviewAndANoteIsKept() = runTest {
        val demo = DemoHarness(this)
        val read = demo.form()

        assertEquals(true, demo.act(read, "kind" to "move", "by" to 1)["ok"])
        val moved = demo.read()
        assertEquals("a move keeps the question", read.dialog()["id"], moved.dialog()["id"])
        assertEquals(1, moved.selected())
        assertEquals("Step 2 of 3: Payment", moved.dialog().strings("preview")?.last())

        demo.act(moved, "kind" to "move", "by" to 5)
        assertEquals("it stops at the last", 2, demo.read().selected())

        demo.act(moved, "kind" to "note", "text" to "  Match the\nheader  ")
        assertEquals("Match the header", demo.read().dialog().string("note"))
    }

    @Test
    fun tabsAndStepsMoveThroughTheQuestions() = runTest {
        val demo = DemoHarness(this)
        var read = demo.form()

        demo.act(read, "kind" to "tab", "to" to 2)
        read = demo.read()
        assertEquals(2, read.current())
        val motion = read.dialog()
        assertEquals("Should the badge animate when the step changes?", motion.string("question"))
        assertTrue("only the first question previews", "preview" !in motion)
        assertTrue("and takes a note", "note" !in motion)
        demo.act(read, "kind" to "note", "text" to "ignored")

        demo.act(read, "kind" to "step", "by" to -1)
        read = demo.read()
        assertEquals(1, read.current())

        assertEquals(
            "That question isn't one the form has.",
            demo.act(read, "kind" to "tab", "to" to 9).string("error")
        )
        assertEquals(
            "The question changed. Check it again before answering.",
            demo.answer(
                read,
                "action" to "form",
                "form" to mapOf("kind" to "step", "by" to 1),
                "dialog" to "nope"
            ).string("error")
        )
        demo.act(demo.read(), "kind" to "tab", "to" to 0)
        val note = demo.read().dialog().string("note")
        assertEquals("a note where none is taken is dropped", "", note)
    }

    @Test
    fun answeringEveryQuestionReviewsThemAndSubmitHasClaudeCarryOn() = runTest {
        val demo = DemoHarness(this)
        var read = demo.form()
        demo.act(read, "kind" to "note", "text" to "Keep it small")
        read = demo.read()
        for (option in listOf("2", "1", "1")) {
            assertEquals(true, demo.pick(read, option)["ok"])
            read = demo.read()
        }
        val review = read.dialog()
        assertEquals("Review your answers", review.string("question"))
        assertEquals("demo-badge-form-3-111", review.string("id"))
        assertEquals(
            listOf(
                "How should the cart badge show the checkout step? → Step dots",
                "Where should the badge sit on small screens? → Header",
                "Should the badge animate when the step changes? → Subtle pulse"
            ),
            review.strings("details")
        )
        val labels = review.dictList("options").map { it["label"] }
        assertEquals(listOf("Submit answers", "Cancel"), labels)
        assertEquals(0, read.selected())

        demo.act(read, "kind" to "tab", "to" to 0)
        val back = demo.read()
        val chosen = back.dialog().dictList("options").map { it["chosen"] == true }
        assertEquals(listOf(false, true, false), chosen)
        assertEquals("the answer stays highlighted", 1, back.selected())

        demo.act(back, "kind" to "tab", "to" to 3)
        assertEquals(true, demo.pick(demo.read(), "1")["ok"])
        demo.advance(1.1)
        assertTrue(
            demo.said().contains(
                "Updating the cart badge: Step dots, in the Header, with a short pulse as " +
                    "the step moves on. I'll keep your note in mind: Keep it small."
            )
        )
        assertNull("Claude moved on", demo.read().dict("dialog"))
    }

    @Test
    fun cancelLeavesTheBadgeAsItIs() = runTest {
        val demo = DemoHarness(this)
        val read = demo.form()
        assertEquals(true, demo.act(read, "kind" to "cancel")["ok"])
        demo.advance(1.1)
        assertTrue(demo.said().contains("No problem — I'll leave the cart badge as it is."))
        assertNull(demo.read().dict("dialog"))
    }

    @Test
    fun notNowAsksNoForm() = runTest {
        val demo = DemoHarness(this)
        demo.send("sub", "id" to TERMINAL)
        demo.advance(37.5)
        val read = demo.read()
        assertEquals(true, demo.pick(read, "2")["ok"])
        demo.advance(1.1)
        assertNull(demo.read().dict("dialog"))
        assertEquals(false, demo.act(read, "kind" to "cancel")["ok"])
    }

    private companion object {
        const val TERMINAL = "demo-storefront-claude"
    }
}
