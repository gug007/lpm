package cx.lpm.mobile.feature.projects.newtab

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentMissing
import cx.lpm.mobile.core.model.AgentOption
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class NewTabMissingAgentTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(install: String?, onInstall: () -> Unit = {}) = compose.setContent {
        LpmTheme {
            Column {
                NewTabMissingAgent(
                    AgentOption("codex", "Codex", emptyList(), missing = AgentMissing(install)),
                    "Studio",
                    onInstall,
                    onCheck = {}
                )
            }
        }
    }

    @Test
    fun itNamesTheComputerAndInstallsThere() {
        var installs = 0
        show("get codex") { installs++ }
        compose.onNodeWithText("Codex isn't installed on Studio").assertExists()
        compose.onNodeWithText("get codex").assertExists()
        compose.onNodeWithText("Install").performClick()
        assertEquals(1, installs)
    }

    @Test
    fun withoutNodeItSaysWhatIsNeededFirst() {
        show(null)
        compose.onNodeWithText(
            "Codex isn't installed on Studio. Installing it takes Node.js, which isn't there either."
        ).assertExists()
        compose.onNodeWithText("Install").assertDoesNotExist()
    }
}
