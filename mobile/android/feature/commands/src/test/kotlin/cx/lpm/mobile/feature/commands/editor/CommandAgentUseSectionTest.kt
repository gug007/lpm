package cx.lpm.mobile.feature.commands.editor

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CommandScope
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CommandAgentUseSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private var draft by mutableStateOf(
        CommandDraft(
            original = null,
            scope = CommandScope.Global,
            folder = null,
            name = "",
            description = "",
            body = "Fix {{ticket}} for {{customer}} on {{branch}}"
        )
    )

    @Test
    fun itSaysWhenAgentsUseTheSkill() {
        compose.setContent {
            LpmTheme {
                CommandAgentUseSection(draft) { draft = draft.copy(agentsCanUse = it) }
            }
        }
        val describe = "Agents choose by the description, so say what the skill is for."
        compose.onNodeWithText("Off: it runs only when you type /name.").assertExists()
        draft = draft.copy(name = "fix-ticket")
        compose.onNodeWithText("Off: it runs only when you type /fix-ticket.").assertExists()
        compose.onNodeWithContentDescription("Agents can use it on their own").performClick()
        assertTrue(draft.agentsCanUse)
        compose.onNodeWithText("On: they use it when a task fits its description.").assertExists()
        compose.onNodeWithText(describe).assertExists()
        compose.onNodeWithText(
            "When an agent uses it on its own, it fills in ticket and customer itself."
        ).assertExists()
        draft = draft.copy(description = "Fixes a ticket", body = "Ship it")
        compose.onNodeWithText(describe).assertDoesNotExist()
        compose.onNodeWithText("it fills in", substring = true).assertDoesNotExist()
    }
}
