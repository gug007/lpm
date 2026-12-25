package cx.lpm.mobile.feature.commands.mcp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.model.McpAgent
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
                detail = "Codex still uses it in every project. Restart agents to pick it up.",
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
            "context7 is off in this project. Restart agents to pick it up.",
            said.text
        )
        assertNull(said.still)
        assertEquals(
            "context7 is on in this project. Restart agents to pick it up.",
            resources.switched(row(claude(true), codex(true)), on = true, agent = null).text
        )
        assertEquals(
            "context7 is off in every project. Restart agents to pick it up.",
            resources.switched(row(codex(false), everywhere = true), on = false, agent = null).text
        )
        assertEquals(
            "context7 is off in Codex in every project. Restart agents to pick it up.",
            resources.switched(off, on = false, agent = McpAgent.Codex).text
        )
    }

    @Test
    fun namesAreJoinedAsIosJoinsThem() {
        assertEquals("a", andList(listOf("a")))
        assertEquals("a and b", andList(listOf("a", "b")))
        assertEquals("a, b, and c", andList(listOf("a", "b", "c")))
    }
}
