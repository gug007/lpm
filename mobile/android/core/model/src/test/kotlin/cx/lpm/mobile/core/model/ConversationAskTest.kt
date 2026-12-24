package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's src/conversation/ask.test.ts, on the phone's ask. */
class ConversationAskTest {
    private fun tool(
        id: String,
        state: ConversationTool.State = ConversationTool.State.Running,
        what: String = "edit",
        verb: String = "Editing",
        subject: String = "deploy.yml",
        path: String = "",
        command: String = "",
        agent: ConversationAgentRun? = null
    ) = ConversationItem(
        id,
        ConversationItem.Kind.Tool(
            ConversationTool(
                what,
                verb,
                subject,
                false,
                path,
                null,
                null,
                "",
                state,
                agent = agent,
                command = command
            )
        )
    )

    private fun run(id: String, command: String, words: String = command) =
        tool(id, what = "run", verb = "Running", subject = words, command = command)

    private fun asks(question: String, vararg details: String, notice: Boolean = false) =
        AgentDialog("d", question, details.toList(), emptyList(), notice = notice)

    private fun prompt(id: String) = ConversationItem(id, ConversationItem.Kind.Prompt(id, 0))

    @Test
    fun `the waiting step is the live turn's newest running call`() {
        val done = ConversationTool.State.Done
        val items = listOf(prompt("p"), tool("a"), tool("b", done), tool("c"), tool("d", done))
        assertEquals("c", ConversationAsk.waitingStep(items)?.id)
        assertNull(ConversationAsk.waitingStep(listOf(tool("a"), prompt("p"), tool("b", done))))
    }

    @Test
    fun `the question the agent waits on is no step until it's answered`() {
        val question = tool("q", what = "other", verb = "Asking", subject = "Which one?")
        val going = listOf(prompt("p"), tool("a"), question)
        assertEquals(listOf("p", "a"), ConversationAsk.withoutQuestion(going).map { it.id })
        val past = listOf(prompt("p"), question, prompt("n"), tool("r", verb = "Asked"))
        assertEquals(past, ConversationAsk.withoutQuestion(past))
    }

    @Test
    fun `the card's step is the call the question names, of several at once`() {
        val steps = ConversationAsk.askedSteps(
            listOf(
                prompt("p"),
                run("a", "rm -rf build-a", "Remove build a"),
                run("b", "rm -rf build-b", "Remove build b")
            )
        )
        assertEquals(listOf("a", "b"), steps.map { it.id })
        val asked = { named: String ->
            ConversationAsk.stepAsked(steps, asks("Do you want to proceed?", named))?.id
        }
        assertEquals("a", asked("rm -rf build-a"))
        assertEquals("b", asked("rm -rf build-b"))
        assertNull(asked("Tool use"))
    }

    @Test
    fun `finds a command the screen wrapped, and a file by its name`() {
        val long = "npm run build -- --filter=" + "x".repeat(80)
        val wrapped = asks("Do you want to proceed?", long.take(50), long.drop(50))
        assertEquals(
            "b",
            ConversationAsk.stepAsked(listOf(run("a", "echo one"), run("b", long)), wrapped)?.id
        )
        val edits = listOf(
            tool("e", subject = "cart", path = "/repo/src/cart.js"),
            tool("f", subject = "readme", path = "/repo/README.md")
        )
        assertEquals(
            "e",
            ConversationAsk.stepAsked(edits, asks("Do you want to make this edit to cart.js?"))?.id
        )
    }

    @Test
    fun `the card's step is the only call running when the question names none`() {
        val mcp = tool("m", what = "other", verb = "Using", subject = "ask_color")
        val ask = asks("Do you want to proceed?", "asker — Ask Color Tool: (MCP)")
        assertEquals("m", ConversationAsk.stepAsked(listOf(mcp), ask)?.id)
        assertNull(ConversationAsk.stepAsked(listOf(mcp, run("a", "echo one")), ask))
        assertNull(ConversationAsk.stepAsked(listOf(mcp), asks("Auto mode is off", notice = true)))
    }

    @Test
    fun `the card's step is none for what a helper asks, whatever the agent itself is running`() {
        val create = asks(
            "Do you want to create prices.js?",
            "Create file · from the general-purpose agent",
            "src/prices.js"
        )
        assertNull(ConversationAsk.stepAsked(listOf(run("a", "sleep 45")), create))
        val build = asks(
            "Do you want to proceed?",
            "Bash command · from the code-reviewer agent",
            "npm run build -- --all"
        )
        assertNull(ConversationAsk.stepAsked(listOf(run("b", "npm run build")), build))
    }

    @Test
    fun `the card's step is never a command or a file the question doesn't name`() {
        val waiting = listOf(run("a", "sleep 45"))
        assertNull(ConversationAsk.stepAsked(waiting, asks("Do you want to create prices.js?")))
        assertNull(
            ConversationAsk.stepAsked(waiting, asks("Do you want to proceed?", "Use", "save_note"))
        )
        val search = tool("s", what = "read", verb = "Searching", subject = "total")
        val edit = tool("e", subject = "cart.js", path = "/repo/src/cart.js")
        val change =
            asks("Do you want to make this edit to cart.js?", "src/cart.js", "1 +  return total;")
        assertEquals("e", ConversationAsk.stepAsked(listOf(search, edit), change)?.id)
        assertNull(ConversationAsk.stepAsked(listOf(search), change))
    }

    @Test
    fun `the card's step is the closest of several alike, not the first`() {
        fun fetch(id: String, url: String) =
            tool(id, what = "read", verb = "Fetching", subject = url)
        val docs = "https://example.com/docs"
        val pages = listOf(fetch("a", docs), fetch("b", "$docs/private"))
        val asked = { url: String ->
            ConversationAsk.stepAsked(pages, asks("Do you want to allow this?", "url: $url"))?.id
        }
        assertEquals("b", asked("$docs/private"))
        assertEquals("a", asked(docs))
        val start = "cd /repo/packages/" + "storefront-".repeat(6) + " && npm run "
        val alike = listOf(run("a", start + "lint"), run("b", start + "publish"))
        val ask = asks("Do you want to proceed?", start + "publish")
        assertEquals("b", ConversationAsk.stepAsked(alike, ask)?.id)
    }

    @Test
    fun `knows a long command by its end once its start is folded away`() {
        val long = "node -e \"" + "console.log(1);".repeat(20) + "\" && npm run publish -- --tag=" +
            "x".repeat(50)
        val folded = asks("Do you want to proceed?", long.takeLast(90)).copy(folded = 12)
        assertEquals("a", ConversationAsk.stepAsked(listOf(run("a", long)), folded)?.id)
    }

    @Test
    fun `the card's step is none for the agent's own question, or a sub-agent`() {
        val asking = tool("q", what = "other", verb = "Asking", subject = "Which date format?")
        assertNull(
            ConversationAsk.stepAsked(
                ConversationAsk.askedSteps(listOf(prompt("p"), asking)),
                asks("Which date format?")
            )
        )
        val sent =
            tool("s", what = "other", agent = ConversationAgentRun.parse(JsonObject(emptyMap())))
        assertTrue(ConversationAsk.askedSteps(listOf(tool("z"), prompt("p"), sent)).isEmpty())
    }

    @Test
    fun `the title names what the step wants and its target`() {
        assertEquals(
            "Claude wants to edit deploy.yml",
            ConversationAsk.title("Claude", tool("a").tool)
        )
        assertEquals(
            "Codex wants to run a command",
            ConversationAsk.title("Codex", tool("a", what = "run", verb = "Running").tool)
        )
        assertNull(ConversationAsk.title("Claude", tool("a", what = "other", verb = "Asking").tool))
        assertNull(ConversationAsk.title("Claude", null))
    }

    @Test
    fun `counts a diff's added and removed lines`() {
        val parts = listOf(
            ConversationPart("File", ConversationPart.Style.Code, "a.ts"),
            ConversationPart("", ConversationPart.Style.Diff, "@@ -3,1 +3,2 @@\n-a\n+b\n+c")
        )
        assertEquals(2 to 1, ConversationAsk.counts(parts))
        assertNull(ConversationAsk.counts(emptyList()))
    }

    private fun option(label: String, typed: Boolean = false) =
        AgentDialogOption("1", label, "", typed)

    @Test
    fun `the agent's recommendation comes off the label`() {
        val picked = ConversationAsk.optionText(option("Yes, hide it elsewhere (Recommended)"))
        assertEquals("Yes, hide it elsewhere", picked.label)
        assertTrue(picked.recommended)
        assertFalse(ConversationAsk.optionText(option("Show it everywhere")).recommended)
        val bare = ConversationAsk.optionText(option("(Recommended)"))
        assertEquals("(Recommended)", bare.label)
        assertFalse(bare.recommended)
    }

    @Test
    fun `the CLI's free-text option reads as a choice`() {
        assertEquals(
            "Something else",
            ConversationAsk.optionText(option("Type something.", typed = true)).label
        )
        assertEquals(
            "Chat about this",
            ConversationAsk.optionText(option("Chat about this", typed = true)).label
        )
        assertEquals("Type something.", ConversationAsk.optionText(option("Type something.")).label)
    }

    @Test
    fun `a pick-many question carries its boxes and submit`() {
        val dialog = AgentDialog.parse(
            Json.parseToJsonElement(
                """{"id": "0123456789abcdef", "question": "Which colors do you like?",
                "options": [{"key": "1", "label": "Red", "checked": false},
                            {"key": "2", "label": "Green", "checked": true},
                            {"key": "3", "label": "Type something", "typed": true, "checked": false},
                            {"key": "4", "label": "Chat about this", "typed": true}],
                "submit": {"key": "\t", "label": "Submit"}}"""
            ).jsonObject
        )!!
        assertEquals(listOf(false, true, false, null), dialog.options.map { it.checked })
        assertEquals(listOf(true, true, false, false), dialog.options.map { it.toggles })
        assertEquals("Submit", dialog.submit?.label)
        assertEquals(AgentDialogOption.SUBMIT_KEY, dialog.submit?.key)
        val older = AgentDialog.parse(
            Json.parseToJsonElement(
                """{"id": "0123456789abcdef", "options": [{"key": "1"}, {"key": "2"}]}"""
            ).jsonObject
        )!!
        assertNull(older.submit)
        assertFalse(older.options.any { it.toggles })
    }
}
