package cx.lpm.mobile.feature.commands.mcp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.commands.McpRunningAgent
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpProblem
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What switching an MCP server says (iOS McpWordsTests, the desktop's mcpText.test.ts). */
@RunWith(RobolectricTestRunner::class)
class McpWordsTest {
    private val resources = ApplicationProvider.getApplicationContext<Context>().resources

    private fun row(vararg agents: String, everywhere: Boolean = false): McpServerRow =
        McpServerList.parse(
            Json.parseToJsonElement(
                """{"servers": [{"key": "global:context7", "name": "context7", "group": "global",
                    "on": true, "switchable": true, "everywhere": $everywhere,
                    "agents": [${agents.joinToString(",")}]}]}"""
            ).jsonObject
        ).servers.single()

    private fun agent(name: String, on: Boolean, everywhere: Boolean) =
        """{"agent": "$name", "on": $on, "everywhere": $everywhere, "scope": "user"}"""

    private fun claude(on: Boolean) = agent("claude", on, everywhere = false)

    private fun codex(on: Boolean) = agent("codex", on, everywhere = true)

    @Test
    fun switchingItOffSaysCodexStillUsesIt() {
        assertEquals(
            McpSwitched(
                text = "context7 is off in Claude Code here.",
                detail = "Codex still uses it in every project.",
                still = McpAgent.Codex,
                turnOff = "Turn off in Codex too"
            ),
            resources.switched(row(claude(false), codex(true)), on = false, agent = null)
        )
    }

    @Test
    fun nothingLeftOnSaysOnlyWhatChanged() {
        val off = row(claude(false), codex(false))
        val said = resources.switched(off, on = false, agent = null)
        assertEquals(
            "context7 is off in this project.",
            said.text
        )
        assertNull(said.still)
        assertEquals(
            "context7 is on in this project.",
            resources.switched(row(claude(true), codex(true)), on = true, agent = null).text
        )
        assertEquals(
            "context7 is off in every project.",
            resources.switched(row(codex(false), everywhere = true), on = false, agent = null).text
        )
        assertEquals(
            "context7 is off in Codex in every project.",
            resources.switched(off, on = false, agent = McpAgent.Codex).text
        )
    }

    @Test
    fun namesAreJoinedAsIosJoinsThem() {
        assertEquals("a", andList(listOf("a")))
        assertEquals("a and b", andList(listOf("a", "b")))
        assertEquals("a, b, and c", andList(listOf("a", "b", "c")))
    }

    private fun running(agent: McpAgent, midTurn: Boolean = false) =
        McpRunningAgent(project = "p", terminal = "t", agent = agent, midTurn = midTurn)

    @Test
    fun theOfferNamesOneAgentAndCountsSeveral() {
        val claude = running(McpAgent.Claude)
        val codex = running(McpAgent.Codex)
        assertNull(resources.restartOffer(emptyList(), uses = true))
        assertEquals(
            McpRestartOffer("Claude Code uses it once it restarts.", "Restart Claude Code"),
            resources.restartOffer(listOf(claude), uses = true)
        )
        assertEquals(
            "Codex runs it until it restarts. It's working now, so it restarts when it finishes.",
            resources.restartOffer(listOf(codex.copy(midTurn = true)), uses = false)?.text
        )
        assertEquals(
            McpRestartOffer("2 agents run it until they restart.", "Restart 2 agents"),
            resources.restartOffer(listOf(claude, codex), uses = false)
        )
        val busy = claude.copy(midTurn = true)
        val said = { agents: List<McpRunningAgent> -> resources.restartOffer(agents, true)?.text }
        assertEquals(
            "2 agents use it once they restart. One is working and restarts when it finishes.",
            said(listOf(busy, codex))
        )
        assertEquals(
            "3 agents use it once they restart. 2 are working and restart when they finish.",
            said(listOf(busy, busy, codex))
        )
        assertEquals(
            "2 agents use it once they restart. " +
                "They're working now, so each restarts when it finishes.",
            said(listOf(busy, busy))
        )
    }

    @Test
    fun aProgramThatIsntThereIsSaidAsTheMacSaysIt() {
        val gone = McpProblem("missing", "uvx isn't installed.", program = "uvx")
        assertEquals("uvx isn't installed.", resources.blocked(gone, true))
    }

    @Test
    fun aServerNotUsedYetSaysWhy() {
        val said = { kind: String, turnedDown: Boolean, command: Boolean ->
            resources.blocked(McpProblem(kind, "Said on its row.", turnedDown), command)
        }
        assertEquals(
            "Codex doesn't use it until you trust this folder. " +
                "Open Codex here and say yes when it asks.",
            said("trust", false, true)
        )
        assertEquals(
            "It was turned down in Claude Code, so Claude Code doesn't start it in this project.",
            said("approval", true, true)
        )
        val waits = "It came with the project, so Claude Code doesn't start it until you allow it. "
        assertEquals(
            waits + "Check the command below first.",
            said("approval", false, true)
        )
        assertEquals(
            waits + "Check the address below first.",
            said("approval", false, false)
        )
    }

    @Test
    fun aKeyKeptAsTextIsNamedWithItsFiles() {
        val draft = McpDraft.new(hasProject = true)
        val claude = draft.copy(agents = listOf(McpAgent.Claude))
        assertEquals(
            "Plain text in .mcp.json, which is usually committed.",
            resources.secretNote(claude)
        )
        assertEquals(
            "Plain text in .mcp.json and .codex/config.toml, which are usually committed.",
            resources.secretNote(draft)
        )
        assertEquals(
            "Plain text in ~/.claude.json.",
            resources.secretNote(claude.copy(group = McpGroup.Global))
        )
        assertNull(resources.secretNote(draft.copy(agents = emptyList())))
    }
}
