package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
            "dialog" to read.sub("dialog")["id"],
            "reqId" to "f-1"
        ) + fields
        return exchange(0.3, "answerAgent", *base.toList().toTypedArray()).single("answerAgent")
    }

    private fun DemoHarness.pick(read: Dict, option: String) =
        answer(read, "action" to "pick", "option" to option)

    private fun DemoHarness.act(read: Dict, vararg form: Pair<String, Any?>) =
        answer(read, "action" to "form", "form" to mapOf(*form))

    /** The sample turn, then "Yes, update it": Claude replies and asks the form. */
    private fun DemoHarness.form(): Dict {
        send("sub", "id" to TERMINAL)
        advance(37.5)
        assertEquals(true, pick(read(), "1")["ok"])
        advance(1.1)
        clear()
        return read()
    }

    private fun Dict.tabs(): List<Dict> = sub("dialog").dictList("tabs")

    private fun Dict.current(): Int = tabs().indexOfFirst { it["current"] == true }

    @Test
    fun yesToTheCartBadgeAsksAFormOfThreeQuestions() = runTest {
        val read = DemoHarness(this).form()
        val dialog = read.sub("dialog")
        assertEquals("How should the cart badge show progress?", dialog.string("question"))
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
            listOf("Item count", "Checkout step", "Dot only"),
            dialog.dictList("options").map { it.string("label") }
        )
        assertEquals("│  Cart  ( 3 )  │", dialog.strings("preview")?.get(1))
        assertEquals("", dialog.string("note"))
    }

    @Test
    fun movesShowEachOptionsPreviewAndANoteIsKept() = runTest {
        val demo = DemoHarness(this)
        val read = demo.form()

        assertEquals(true, demo.act(read, "kind" to "move", "by" to 1)["ok"])
        val moved = demo.read()
        assertEquals(read.sub("dialog")["id"], moved.sub("dialog")["id"])
        assertEquals("│  Cart · 2/3   │", moved.sub("dialog").strings("preview")?.get(1))

        demo.act(moved, "kind" to "move", "by" to 5)
        val last = demo.read().sub("dialog").strings("preview")?.last()
        assertEquals("Something is in the cart", last)

        demo.act(moved, "kind" to "note", "text" to "  Match the\nheader  ")
        assertEquals("Match the header", demo.read().sub("dialog").string("note"))
    }

    @Test
    fun tabsAndStepsMoveThroughTheQuestions() = runTest {
        val demo = DemoHarness(this)
        var read = demo.form()

        demo.act(read, "kind" to "tab", "to" to 2)
        read = demo.read()
        assertEquals(2, read.current())
        val motion = read.sub("dialog")
        assertEquals("Should the badge animate when it changes?", motion.string("question"))
        assertTrue("only the first question previews", "preview" !in motion)
        assertTrue("and takes a note", "note" !in motion)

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
    }

    @Test
    fun answeringEveryQuestionReviewsThemAndSubmitHasClaudeCarryOn() = runTest {
        val demo = DemoHarness(this)
        var read = demo.form()
        for (option in listOf("2", "1", "3")) {
            assertEquals(true, demo.pick(read, option)["ok"])
            read = demo.read()
        }
        val review = read.sub("dialog")
        assertEquals("Review your answers", review.string("question"))
        assertEquals(
            listOf(
                "How should the cart badge show progress? → Checkout step",
                "Where should the badge sit? → On the cart icon",
                "Should the badge animate when it changes? → No animation"
            ),
            review.strings("details")
        )
        assertEquals(3, read.current())
        assertTrue(read.tabs().all { it["done"] == true })

        demo.act(read, "kind" to "tab", "to" to 0)
        val back = demo.read().sub("dialog")
        assertEquals(
            listOf(false, true, false),
            back.dictList("options").map { it["chosen"] == true }
        )

        demo.act(demo.read(), "kind" to "tab", "to" to 3)
        demo.clear()
        assertEquals(true, demo.pick(demo.read(), "1")["ok"])
        demo.advance(1.1)
        assertTrue(demo.pushed.any { it.t == "o" })
        assertEquals(JsonNull, demo.read()["dialog"])
    }

    @Test
    fun cancelDeclinesTheFormAndClaudeWaitsForWhatToDo() = runTest {
        val demo = DemoHarness(this)
        val read = demo.form()
        assertEquals(true, demo.act(read, "kind" to "cancel")["ok"])
        demo.advance(1.1)
        assertFalse(demo.pushed.any { it.t == "o" })
        val after = demo.read()
        assertEquals(JsonNull, after["dialog"])
        assertEquals("claude_code_$TERMINAL", after.string("key"))
    }

    @Test
    fun notNowAsksNoForm() = runTest {
        val demo = DemoHarness(this)
        demo.send("sub", "id" to TERMINAL)
        demo.advance(37.5)
        val read = demo.read()
        assertEquals(true, demo.pick(read, "2")["ok"])
        demo.advance(1.1)
        assertEquals(JsonNull, demo.read()["dialog"])
        assertEquals(false, demo.act(read, "kind" to "cancel")["ok"])
    }

    private companion object {
        const val TERMINAL = "demo-storefront-claude"
    }
}
