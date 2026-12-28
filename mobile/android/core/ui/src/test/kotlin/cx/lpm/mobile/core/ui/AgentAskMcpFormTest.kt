package cx.lpm.mobile.core.ui

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.McpForm
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.McpFormField
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** What's written in a field of an MCP server's form, before it's set. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskMcpFormTest {
    @get:Rule
    val compose = createComposeRule()

    private val acts = mutableListOf<Pair<McpFormAction, McpFormAction?>>()

    private val form = McpForm(
        server = "releases",
        message = "Plan the release",
        fields = listOf(
            McpFormField(
                "Release name",
                required = true,
                current = true,
                kind = McpFormField.Kind.Text
            ),
            McpFormField("Channel")
        )
    )
    private val ask = AgentAsk(
        AgentDialogRead(
            "web",
            "t-1",
            "claude_code_t-1",
            42,
            AgentDialog("m-1", form.message, emptyList(), emptyList(), mcpForm = form)
        )
    )

    private fun show(form: McpForm = this.form): StateRestorationTester =
        StateRestorationTester(compose).apply {
            setContent {
                LpmTheme {
                    AgentAskMcpForm(
                        ask = ask,
                        form = form,
                        onAct = { action, first -> acts += action to first },
                        header = {}
                    )
                }
            }
        }

    @Test
    fun wordsTypedInAFieldSurviveTurningThePhone() {
        val screen = show()
        compose.onNode(hasSetTextAction()).performTextReplacement("Spring cleaning")
        screen.emulateSavedInstanceStateRestore()
        compose.onNode(hasSetTextAction()).assertTextEquals("Spring cleaning")
        compose.onNodeWithText("Set").performClick()
        assertEquals(listOf(McpFormAction.Text("Spring cleaning") to null), acts)
    }

    @Test
    fun wordsTooLongForTheFieldAreSaidWholeAndNotSent() {
        show()
        val long = "a".repeat(1_001)
        compose.onNode(hasSetTextAction()).performTextReplacement(long)
        compose.onNodeWithText("That answer is too long. Keep it under 1,000 characters.")
            .assertExists()
        compose.onNode(hasSetTextAction()).assertTextEquals(long)
        compose.onNodeWithText("Set").assertIsNotEnabled()
        compose.onNodeWithText("Accept").performClick()
        assertEquals(emptyList<Any>(), acts)
        compose.onNodeWithText("Decline").performClick()
        assertEquals(listOf(McpFormAction.Decline to null), acts)
    }

    @Test
    fun aTextTooLongToShowIsKeptUntilItIsWrittenAgain() {
        show(
            form.copy(
                fields = form.fields.map {
                    if (it.current) it.copy(value = "The big spring …", cut = true) else it
                }
            )
        )
        compose.onNodeWithText("Too long to show in full. Write it again to change it.")
            .assertExists()
        compose.onNodeWithText("Set").performClick()
        assertEquals(emptyList<Any>(), acts)
        compose.onNodeWithText("Accept").performClick()
        assertEquals(listOf(McpFormAction.Accept to null), acts)
        acts.clear()
        compose.onNodeWithText("Clear").performClick()
        assertEquals(listOf(McpFormAction.Text("") to null), acts)
    }
}
