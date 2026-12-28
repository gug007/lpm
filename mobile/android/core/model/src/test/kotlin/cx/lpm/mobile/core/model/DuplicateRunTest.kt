package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** What "Run in duplicates" starts in the copies and sends them (iOS `DuplicateRunTests`). */
class DuplicateRunTest {
    private fun action(name: String, cmd: String, type: String = "terminal", more: String = "") =
        """{"name":"$name","type":"$type","cmd":${Json.encodeToString(cmd)}$more}"""

    private fun project(vararg actions: String) = Project.parse(
        Json.parseToJsonElement(
            """{"name":"web","actions":[${actions.joinToString(",")}]}"""
        ).jsonObject
    )

    private fun seeded(project: Project, action: String = "", agent: String = "") =
        DuplicateOptions().matching(DuplicateRun("Fix it", action = action, agent = agent), project)

    private val test = action("test", "npm test")
    private val claude = action("claude", "claude --model opus")
    private val codex = action("codex", "codex")

    @Test
    fun `the copies run the action the terminal was started from`() {
        val review = action("more:review", "claude \"Review\"")
        val web = project(claude, test, """{"name":"more","children":[$review]}""")
        assertEquals("test", seeded(web, action = "test", agent = "claude").actionName)
        assertEquals("more:review", seeded(web, action = "more:review").actionName)
        assertEquals("claude", seeded(web, action = "gone", agent = "claude").actionName)
    }

    @Test
    fun `else the first action that opens an agent, the terminal's own before others`() {
        val web = project(test, claude, codex)
        assertEquals("claude", seeded(web).actionName)
        assertEquals("codex", seeded(web, agent = "codex").actionName)
        assertEquals("claude", seeded(web, agent = "gemini").actionName)
        assertEquals(RunMode.Action, seeded(web).runMode)
    }

    @Test
    fun `an agent with a task of its own, or that asks first, is passed over`() {
        val web = project(
            action("fix", "claude \"Fix the tests\""),
            action("ask", "claude", more = ""","prompt":"Review""""),
            action("issue", "claude", more = ""","inputs":[{"key":"id"}]"""),
            action("quiet", "claude", type = "background"),
            codex
        )
        assertEquals("codex", seeded(web, agent = "claude").actionName)
    }

    @Test
    fun `else the terminal's agent as a command`() {
        val known = seeded(project(test), agent = "claude")
        assertEquals(RunMode.Command to "claude", known.runMode to known.command)
        val shell = seeded(project())
        assertEquals(RunMode.Command to "", shell.runMode to shell.command)
    }

    @Test
    fun `only copies that run an agent get the prompt`() {
        val web = project(test, claude, action("quiet", "claude -p hi", type = "background"))
        val run = DuplicateRun("Fix it", files = listOf("/up/a.jpg"))
        fun sent(mode: RunMode, action: String = "", command: String = "") = DuplicateOptions(
            prompt = "Fix the cart",
            runMode = mode,
            actionName = action,
            command = command
        ).forCopies(run, web).prompt
        assertEquals("Fix the cart /up/a.jpg", sent(RunMode.Action, action = "claude"))
        assertEquals("Fix the cart /up/a.jpg", sent(RunMode.Command, command = "cd app && codex"))
        assertEquals("", sent(RunMode.Action, action = "test"))
        assertEquals("", sent(RunMode.Action, action = "quiet"))
        assertEquals("", sent(RunMode.Command, command = "npm test"))
        assertEquals("", sent(RunMode.Command))
        assertEquals("", sent(RunMode.None, action = "claude", command = "claude"))
    }

    @Test
    fun `a prompt takes the place of the action's own task, or goes to the terminal's agent`() {
        val web = project(
            action("fix", "claude --model opus \"Fix the tests\""),
            action("sum", "git log | claude -p \"Sum this up\"")
        )
        fun sent(name: String, prompt: String, agent: String): Pair<String, String> {
            val run = DuplicateRun(prompt, action = name, agent = agent)
            val options = seeded(web, name, agent).copy(prompt = prompt)
            assertEquals(name == "fix" || agent != "", options.promptsCopies(run, web))
            val copies = options.forCopies(run, web)
            val runs = if (copies.runMode == RunMode.Action) copies.actionName else copies.command
            return runs to copies.prompt
        }
        assertEquals("fix" to "Tidy up", sent("fix", "Tidy up", agent = "codex"))
        assertEquals("codex" to "Tidy up", sent("sum", "Tidy up", agent = "codex"))
        assertEquals("sum" to "", sent("sum", "Tidy up", agent = ""))
        assertEquals("a blank prompt leaves it its own", "sum" to "", sent("sum", " ", "codex"))
    }

    @Test
    fun `the agent that starts in place of an action is named only when it does`() {
        val web = project(
            action("fix", "claude \"Fix the tests\""),
            action("sum", "git log | claude -p \"Sum this up\""),
            test
        )
        fun starts(name: String, prompt: String = "Tidy up", agent: String = "codex") =
            seeded(web, name, agent).copy(prompt = prompt)
                .standIn(DuplicateRun(prompt, action = name, agent = agent), web)
        assertEquals("codex", starts("sum"))
        assertEquals("a blank prompt leaves it its own task", null, starts("sum", " "))
        assertEquals(null, starts("sum", agent = ""))
        assertEquals(null, starts("fix"))
        assertEquals(null, starts("test"))
    }

    @Test
    fun `a plain duplicate keeps a prompt nothing would take`() {
        val web = project(claude, action("sum", "git log | claude -p \"Sum this up\""), test)
        fun field(mode: RunMode, action: String = "", command: String = ""): Pair<Boolean, String> {
            val options = DuplicateOptions(
                prompt = "Tidy up",
                runMode = mode,
                actionName = action,
                command = command
            )
            return options.agentTakesPrompt(web) to options.sent(web).prompt
        }
        assertEquals(true to "Tidy up", field(RunMode.Action, "claude"))
        assertEquals(false to "", field(RunMode.Action, "sum"))
        assertEquals(false to "", field(RunMode.Action, "test"))
        assertEquals(false to "", field(RunMode.Command, command = "npm test"))
        assertEquals(false to "", field(RunMode.None))
        assertEquals(true to "Tidy up", field(RunMode.Command, command = "npx codex"))
    }

    @Test
    fun `which commands a prompt can be handed to`() {
        fun takes(cmd: String) = takesPrompt(cmd, agentCli(cmd, HandoffAgent.ALL.map { it.cli })!!)
        listOf(
            "claude",
            "claude \"x\"",
            "claude /review",
            "claude 'Don'\\''t stop'",
            "claude -p \"x y\" --verbose",
            "claude --settings '{\"ultracode\":true}' \"x y\"",
            "claude \"x y\" --add-dir ../lib",
            "claude --allowedTools Edit \"Bash(git *)\"",
            "claude --append-system-prompt \"$(cat rules.md)\"",
            "cd \"my app\" && npx claude \"x y\"",
            "cat notes.md | claude -p",
            "claude \"x y\"\n",
            "codex exec --json \"x\" -m gpt-6",
            "codex -c 'model=\"a b\"' \"x y\"",
            "codex resume --last",
            "gemini -y -p \"x\"",
            "gemini --prompt-interactive=\"x y\"",
            "opencode ~/app --prompt \"x\"",
            "opencode run \"x\" --auto"
        ).forEach { assertEquals(it, true, takes(it)) }
        listOf(
            "cat notes.md | claude -p \"sum it up\"",
            "claude -p \"sum it up\" | tee log",
            "claude \"x y\" && echo done",
            "claude \"x y\"\necho done",
            "claude \"$(cat task.md)\"",
            "claude $(cat task.md)",
            "claude < task.md",
            "claude \"one\" \"two\"",
            "claude \"one\"' two'",
            "claude fix the tests",
            "claude --some-new-flag \"x y\"",
            "codex exec -",
            "codex resume abc \"x y\"",
            "opencode run fix the tests",
            "opencode serve",
            "gemini -p \"one\" \"two\"",
            "bash -c \"cd app; claude 'x y'\"",
            "claude \"x y"
        ).forEach { assertEquals(it, false, takes(it)) }
    }

    @Test
    fun `the files follow the prompt, and a blank one sends nothing`() {
        val run = DuplicateRun("Fix it", files = listOf("/up/a.jpg", "/up/b.pdf"))
        assertEquals("Fix the cart /up/a.jpg /up/b.pdf", run.body("Fix the cart"))
        assertEquals("Fix the cart\n/up/a.jpg /up/b.pdf", run.body("Fix the cart\n"))
        assertEquals("", run.body(" \n"))
        assertEquals("Fix the cart", DuplicateRun("").body("Fix the cart"))
    }

    @Test
    fun `the tab names the action that opened it`() {
        fun tab(json: String) = TerminalInfo.parse(Json.parseToJsonElement(json).jsonObject)
        assertEquals("review", tab("""{"id":"t","action":"review"}""").action)
        assertEquals("", tab("""{"id":"t"}""").action)
    }

    @Test
    fun `the agent that starts is named, and one task each goes only to an agent`() {
        val web = project(test, claude)
        val options = DuplicateOptions(
            count = 2,
            runMode = RunMode.Command,
            command = "claude",
            prompts = listOf("One", "Two"),
            promptEach = true
        )
        assertEquals("Claude Code", options.agentName(web))
        assertEquals(options, options.sent(web))
        val picked = options.copy(runMode = RunMode.Action, actionName = "claude")
        assertEquals("Claude Code", picked.agentName(web))
        val tests = options.copy(command = "npm test")
        assertNull(tests.agentName(web))
        assertFalse("nothing that starts would take them", tests.sent(web).promptEach)
    }
}
