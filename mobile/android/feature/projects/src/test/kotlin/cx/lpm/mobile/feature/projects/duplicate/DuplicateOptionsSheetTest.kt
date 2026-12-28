package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextReplacement
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.feature.projects.project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class DuplicateOptionsSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private fun action(name: String, label: String, cmd: String) = Action.parse(
        Json.parseToJsonElement(
            """{"name":"$name","label":"$label","type":"terminal","cmd":"$cmd"}"""
        ).jsonObject
    )

    private val actions = listOf(
        action("test", "Test", "npm test"),
        action("claude", "Claude", "claude"),
        action("sum", "Sum up", "git log | claude -p 'Sum this up'")
    )
    private val confirmed = mutableListOf<DuplicateOptions>()

    private fun show(run: DuplicateRun? = null, each: Boolean = false) = compose.setContent {
        LpmTheme {
            DuplicateOptionsSheet(
                project = project("web", actions = actions),
                defaults = DuplicateOptions(),
                onConfirm = { confirmed += it },
                onDismiss = {},
                run = run,
                canPromptEachCopy = each
            )
        }
    }

    private fun prompt(text: String) = compose.onNode(hasSetTextAction() and hasText(text))

    @Test
    fun `Run in duplicates shows the prompt first and hands it back as edited`() {
        show(DuplicateRun("Fix the badge"))
        compose.onNodeWithText("Run in duplicates").assertIsDisplayed()
        compose.onNodeWithText("Duplicate web").assertDoesNotExist()
        compose.onNodeWithText("Prompt for both runs").assertIsDisplayed()
        compose.onNodeWithText("web gets it in its open terminal, the copy once it's ready.")
            .assertIsDisplayed()
        prompt("Fix the badge").assertIsDisplayed().performTextReplacement("Fix the cart badge")
        compose.onNodeWithText("Run").performClick()
        assertEquals(
            listOf("Fix the cart badge" to "claude"),
            confirmed.map { it.prompt to it.actionName }
        )
    }

    @Test
    fun `copies that run no agent aren't counted for the prompt`() {
        show(DuplicateRun("Fix the badge", files = listOf("/up/a.jpg"), action = "test"))
        compose.onNodeWithText("Prompt for web").assertIsDisplayed()
        compose.onNodeWithText(
            "Only web gets this prompt, in its open terminal. The attached file goes with it."
        ).assertIsDisplayed()
        compose.onNodeWithText("Command").performScrollTo().performClick()
        compose.onNodeWithText("Prompt for web").performScrollTo().assertIsDisplayed()
        compose.onNode(hasSetTextAction() and hasText("Command")).performScrollTo()
            .performTextReplacement("codex")
        compose.onNodeWithText("Prompt for both runs").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(
            "web gets it in its open terminal, the copy once it's ready. " +
                "The attached file goes with it."
        ).assertIsDisplayed()
    }

    @Test
    fun `the title and note follow the copies and what runs on them`() {
        show(DuplicateRun("Fix the badge", copies = 2))
        compose.onNodeWithText("Prompt for all 3 runs").assertIsDisplayed()
        compose.onNodeWithText("web gets it in its open terminal, the copies once they're ready.")
            .assertIsDisplayed()
        compose.onNodeWithText("Nothing").performScrollTo().performClick()
        compose.onNodeWithText("Prompt for web").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Only web gets this prompt, in its open terminal.")
            .assertIsDisplayed()
        prompt("Fix the badge").performTextClearance()
        compose.onNodeWithText("Nothing is sent while this is blank.").assertIsDisplayed()
        compose.onNodeWithText("Run").performClick()
        assertEquals(listOf(RunMode.None to ""), confirmed.map { it.runMode to it.prompt })
    }

    @Test
    fun `Duplicate keeps its title and asks for a prompt only with something to run`() {
        show()
        compose.onNodeWithText("Duplicate web").assertIsDisplayed()
        compose.onNodeWithText("Run in duplicates").assertDoesNotExist()
        compose.onNodeWithText("Prompt for an AI agent (optional)").assertDoesNotExist()
        compose.onNodeWithText("Create 1 copy").assertIsDisplayed()
        compose.onNodeWithText("Command").performScrollTo().performClick()
        compose.onNodeWithText("Create 1 copy").assertIsDisplayed()
        compose.onNodeWithText("Prompt for both runs").assertDoesNotExist()
    }

    @Test
    fun `Duplicate asks for a prompt only for an agent that takes one, and keeps it`() {
        val field = "Prompt for an AI agent (optional)"
        fun command(text: String, was: String = "Command") =
            compose.onNode(hasSetTextAction() and hasText(was)).performScrollTo()
                .performTextReplacement(text)
        show()
        compose.onNodeWithText("Command").performScrollTo().performClick()
        compose.onNodeWithText(field).assertDoesNotExist()
        command("claude")
        compose.onNodeWithText(field).performScrollTo().performTextReplacement("Fix the badge")
        command("git log | claude -p 'Sum up'", was = "claude")
        prompt("Fix the badge").assertDoesNotExist()
        command("codex", was = "git log | claude -p 'Sum up'")
        prompt("Fix the badge").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun `the action's row names the agent that starts in its place`() {
        show(DuplicateRun("Fix the badge", action = "sum", agent = "codex"))
        compose.onNodeWithText("Prompt for both runs").assertIsDisplayed()
        compose.onNodeWithText("Codex").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Sum up").assertDoesNotExist()
        compose.onNodeWithText(
            "Sum up can't take a prompt, so Codex starts on the copy instead. " +
                "Requires the lpm app open on your Mac."
        ).performScrollTo().assertIsDisplayed()
        prompt("Fix the badge").performScrollTo().performTextClearance()
        compose.onNodeWithText("Sum up").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun `several copies can have a task each, and the footer names the agent`() {
        show(each = true)
        compose.onNodeWithText("Command").performScrollTo().performClick()
        compose.onNodeWithText(
            "Runs in the new copy's terminal once it's ready. " +
                "Requires the lpm app open on your Mac."
        ).performScrollTo().assertIsDisplayed()
        compose.onNode(hasSetTextAction() and hasText("Command")).performScrollTo()
            .performTextReplacement("claude")
        compose.onNodeWithText("One each").assertDoesNotExist()
        compose.onNodeWithContentDescription("Increment Copies").performScrollTo().performClick()
        compose.onNodeWithText("Create 2 copies").assertIsDisplayed()
        compose.onNodeWithText(
            "Claude Code starts in each new copy once it's ready. " +
                "Requires the lpm app open on your Mac."
        ).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("One each").performScrollTo().performClick()
        compose.onNode(hasSetTextAction() and hasText("Task for copy 2")).performScrollTo()
            .performTextReplacement("Fix the login")
        compose.onNodeWithText("Create 2 copies").performClick()
        assertEquals(listOf("", "Fix the login"), confirmed.single().prompts)
        assertEquals(true, confirmed.single().promptEach)
    }

    @Test
    fun `a Mac that takes one prompt isn't offered one each`() {
        show()
        compose.onNodeWithContentDescription("Increment Copies").performScrollTo().performClick()
        compose.onNodeWithText("Command").performScrollTo().performClick()
        compose.onNode(hasSetTextAction() and hasText("Command")).performScrollTo()
            .performTextReplacement("claude")
        compose.onNodeWithText("One each").assertDoesNotExist()
    }
}
