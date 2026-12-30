package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpEntryDraft
import cx.lpm.mobile.core.model.McpServerForm
import cx.lpm.mobile.core.model.McpServerList
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class McpServerFormFieldsTest {
    @get:Rule
    val compose = createComposeRule()

    private var draft by mutableStateOf(McpDraft.new(hasProject = true))
    private var filled by mutableStateOf(true)
    private var pasting by mutableStateOf(false)
    private var allowed = 0

    private fun show(list: McpServerList? = null) = compose.setContent {
        LpmTheme {
            McpServerFormFields(
                draft = draft,
                list = list,
                pasting = pasting,
                filled = filled,
                actions = McpFormActions(
                    edit = { draft = it(draft) },
                    setName = {},
                    setCommand = {},
                    use = {
                        draft = draft.withPasted(it)
                        filled = true
                        pasting = false
                    },
                    closePaste = {},
                    allow = { allowed++ }
                )
            )
        }
    }

    private fun json(text: String) = Json.parseToJsonElement(text).jsonObject

    @Test
    fun `a new server starts in the paste field, which says what it takes`() {
        filled = false
        show()
        val field = compose.onNodeWithContentDescription(PASTE)
        field.assertIsFocused()
        compose.onNodeWithText("or fill it in").assertExists()
        field.performTextInput("not a server")
        compose.onNodeWithText(FAILED).assertExists()
        field.performTextInput("s")
        compose.onNodeWithText(FAILED).assertDoesNotExist()
        field.performImeAction()
        compose.onNodeWithText(FAILED).assertExists()
    }

    @Test
    fun `a pasted line fills the form in and the paste field leaves`() {
        filled = false
        show()
        compose.onNodeWithContentDescription(PASTE)
            .performTextInput("claude mcp add gh -- npx -y gh-mcp")
        compose.onNodeWithContentDescription(PASTE).assertDoesNotExist()
        assertEquals("gh", draft.name)
        assertEquals("npx", draft.command)
    }

    @Test
    fun `a line typed with whole words from the keyboard waits for its end`() {
        filled = false
        show()
        val field = compose.onNodeWithContentDescription(PASTE)
        for (word in listOf("claude", "mcp", "add", "gh", "--", "npx", "-y", "gh-mcp")) {
            field.performTextInput("$word ")
            compose.onNodeWithText(FAILED).assertDoesNotExist()
        }
        field.performImeAction()
        assertEquals("npx", draft.command)
        assertEquals("-y\ngh-mcp", draft.args)
    }

    @Test
    fun `a server pasted in the box over a saved one fills the form in`() {
        pasting = true
        show()
        compose.onNodeWithContentDescription("Server JSON or mcp add command")
            .performTextInput("""{"mcpServers": {"docs": {"url": "https://a.dev/mcp"}}}""")
        compose.onNodeWithText("Fill in").assertDoesNotExist()
        assertEquals("https://a.dev/mcp", draft.url)
    }

    @Test
    fun `a key written as text says where and reads from the shell instead`() {
        draft = draft.copy(
            name = "gh",
            command = "npx",
            env = listOf(McpEntryDraft.blank("API-KEY", "abc")),
            agents = listOf(McpAgent.Claude)
        )
        show()
        val note = "Plain text in .mcp.json, which is usually committed."
        compose.onNodeWithText(note).assertExists()
        compose.onNodeWithText("Read it from my shell").performScrollTo().performClick()
        compose.onNodeWithText(note).assertDoesNotExist()
        assertTrue(draft.env.single().fromShell)
        assertEquals("API_KEY", draft.env.single().value)
    }

    @Test
    fun `a server that came with the project can be allowed there`() {
        val key = """"key": "project:pg", "name": "pg", "group": "project", "transport": "stdio""""
        draft = McpDraft.of(McpServerForm.parse(json("""{$key, "command": "npx"}""")))
        show(
            McpServerList.parse(
                json(
                    """{"hasProject": true, "servers": [{$key,
                         "problem": {"kind": "approval", "text": "Not allowed yet."}}]}"""
                )
            )
        )
        compose.onNodeWithText("Check the command below first.", substring = true).assertExists()
        compose.onNodeWithText("Allow").performClick()
        assertEquals(1, allowed)
    }

    private companion object {
        const val PASTE = "Paste JSON or a claude mcp add command"
        const val FAILED = "No server found in that. Paste its JSON or its mcp add command."
    }
}
