package cx.lpm.mobile.feature.claudeaccount

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.model.TerminalInfo
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What moving a tab to another account says it does to what the agent is on. */
@RunWith(RobolectricTestRunner::class)
class TabClaudeAccountMenuTest {
    @get:Rule
    val compose = createComposeRule()

    private val accounts = ClaudeAccounts.parse(
        Json.parseToJsonElement(
            """{"accounts": [{"id": "default", "signedIn": true},
                {"id": "work", "label": "Work", "signedIn": true}]}"""
        ).jsonObject
    )
    private val term = TerminalInfo.parse(
        Json.parseToJsonElement("""{"id": "t-1", "label": "Claude"}""").jsonObject
    )

    @Test
    fun saysWhatHappensToTheTurnOrTheQuestion() {
        var agent: AgentState? by mutableStateOf(null)
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        TabClaudeAccountChoices(
                            TabClaudeAccountMenuUiState(accounts = accounts),
                            term,
                            agent,
                            onPick = {}
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Continue this conversation on").assertExists()
        agent = AgentState.Working
        compose.onNodeWithText("Interrupt this turn and continue it on").assertExists()
        agent = AgentState.NeedsYou
        compose.onNodeWithText("Close this question and continue on").assertExists()
    }
}
