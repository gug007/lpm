package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationMail
import cx.lpm.mobile.core.model.AutomationMailAnswer
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.SlashCommand
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class EditorFormTest {
    @get:Rule
    val compose = createComposeRule()

    private var state by mutableStateOf(
        AutomationEditorUiState(
            projects = listOf(
                EditorChoice("storefront", "storefront"),
                EditorChoice("blog", "blog")
            ),
            deletable = true
        )
    )
    private var deleted = false

    private fun show() = compose.setContent {
        LpmTheme {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                EditorForm(
                    state = state,
                    onEdit = { change -> state = state.copy(draft = change(state.draft)) },
                    deleteCopies = false,
                    onDeleteCopiesChange = {},
                    onDelete = { deleted = true }
                )
            }
        }
    }

    @Test
    fun theEmailsThatWouldHaveStartedItAreListedUnderTheSchedule() {
        val yesterday = System.currentTimeMillis() - 86_400_000L
        val mail = AutomationMail(
            count = 3,
            emails = listOf(AutomationMail.Email("Stripe", "Invoice is past due", yesterday)),
            unchecked = listOf("Support")
        )
        state = state.copy(
            keptSchedule = true,
            keptScheduleText = "When an email arrives",
            mail = AutomationMailAnswer.Found(mail)
        )
        show()
        compose.onNodeWithText("3 emails in the last 30 days match · Couldn't check Support")
            .performScrollTo().assertExists()
        compose.onNodeWithText("Invoice is past due").assertExists()
        state = state.copy(mail = AutomationMailAnswer.Found(AutomationMail(count = 0)))
        compose.onNodeWithText("No email from the last 30 days matches").assertExists()
    }

    @Test
    fun aSlashThatStartsThePromptListsTheSkills() {
        val skills = listOf("fix-ticket" to "<ticket>", "explain" to "").map { (name, asks) ->
            SlashCommand(name, "", asks, SlashCommand.LPM_SOURCE, scope = CommandScope.Global)
        }
        state = state.copy(draft = state.draft.copy(prompt = "/"), skills = skills)
        show()
        compose.onNodeWithText("/explain").performScrollTo().assertExists()
        compose.onNodeWithText("/fix-ticket", substring = true)
            .performSemanticsAction(SemanticsActions.OnClick)
        assertEquals("/fix-ticket ", state.draft.prompt)
        compose.onNodeWithText("It asks for <ticket>.").performScrollTo().assertExists()
        compose.onNodeWithText("/explain").assertDoesNotExist()
    }

    @Test
    fun pickingProjectsSaysWhereTheJobRuns() {
        show()
        compose.onNodeWithText("No project selected — runs on its own in your home folder.")
            .assertExists()
        compose.onNode(hasText("storefront") and hasClickAction()).performClick()
        compose.onNodeWithText("Runs in the selected project.").assertExists()
        compose.onNode(hasText("blog") and hasClickAction()).performClick()
        compose.onNodeWithText("Runs in the selected projects.").assertExists()
        assertEquals(listOf("storefront", "blog"), state.draft.targets)
    }

    @Test
    fun everyProjectTakesThePlaceOfThePicks() {
        show()
        compose.onNodeWithText("Also the ones you add later").assertExists()
        compose.onNode(hasText("storefront") and hasClickAction()).performClick()
        compose.onNodeWithText("Every project").performClick()
        compose.onNodeWithText("Runs in every project.").assertExists()
        compose.onNodeWithText("storefront").assertDoesNotExist()
        assertEquals(emptyList<String>(), state.draft.targets)
        assertTrue(state.draft.everyProject)
    }

    @Test
    fun everyProjectSaysWhyItCant() {
        state = state.copy(everyProjectProblem = "An action belongs to one project")
        show()
        compose.onNodeWithText("An action belongs to one project").assertExists()
        compose.onNodeWithText("Every project").assertIsNotEnabled()
    }

    @Test
    fun anAgentThatIsntInstalledSaysSo() {
        val note = "Codex isn't installed on Studio, so its runs can't start."
        state = state.copy(
            draft = JobEditorDraft(agent = "codex"),
            missingAgents = listOf("codex"),
            missingAgentNote = note
        )
        show()
        compose.onNodeWithText("Codex · Not installed").performScrollTo().assertExists()
        compose.onNodeWithText(note).assertExists()
    }

    @Test
    fun certainDaysShowTheWeekAndTheSummaryFollows() {
        show()
        compose.onNodeWithText("Repeat").performScrollTo().performClick()
        compose.onNodeWithText("On certain days").performClick()
        assertEquals(emptyList<String>(), state.draft.days)
        compose.onNodeWithText("Pick at least one day.").assertExists()
        compose.onNodeWithText("Days").assertDoesNotExist()
        compose.onNodeWithContentDescription("Monday").performScrollTo().performClick()
        compose.onNodeWithContentDescription("Tuesday").performClick()
        compose.onNodeWithContentDescription("Tuesday").assertIsSelected()
        compose.onNodeWithText("Pick at least one day.").assertDoesNotExist()
        compose.onNodeWithText("Every picked day").assertExists()
        assertEquals(listOf("mon", "tue"), state.draft.days)
        compose.onNodeWithText(
            "Mon, Tue at 09:00. It starts within a few minutes of that time, so automations " +
                "set to the same hour don't all begin at once."
        ).assertExists()
    }

    @Test
    fun aRandomWindowAddsItsEndAndRunsADay() {
        show()
        compose.onNodeWithContentDescription("A random time in a window").performScrollTo()
            .performClick()
        assertTrue(state.draft.randomWindow)
        compose.onNodeWithText("Between").assertExists()
        compose.onNodeWithText("Runs a day").assertExists()
    }

    @Test
    fun aKeptScheduleIsShownNotEdited() {
        state = state.copy(keptSchedule = true, keptScheduleText = "Cron 0 9 * * 1", editing = true)
        show()
        compose.onNodeWithText("Cron 0 9 * * 1").performScrollTo().assertExists()
        compose.onNodeWithText("Repeat").assertDoesNotExist()
        compose.onNodeWithText("Delete automation").performScrollTo().performClick()
        assertTrue(deleted)
    }

    @Test
    fun anActionAsksForItsProjectThenOffersThatProjectsActions() {
        state = state.copy(draft = JobEditorDraft(runMode = RunMode.Action))
        show()
        compose.onNodeWithText(
            "An action belongs to one project. Pick the project, then the action."
        ).performScrollTo().assertExists()
        compose.onNodeWithText("Choose a project").performScrollTo().performClick()
        compose.onAllNodesWithText("blog").onLast().performClick()
        assertEquals(listOf("blog"), state.draft.targets)

        state = state.copy(
            draft = state.draft.copy(action = "deploy"),
            action = ActionField(
                project = "blog",
                choices = listOf(EditorChoice("lint", "Lint")),
                missing = "deploy"
            )
        )
        compose.onNodeWithText("blog doesn't have the action “deploy”. Pick another action.")
            .performScrollTo().assertExists()
        compose.onNodeWithText("Select an action").performScrollTo().performClick()
        compose.onNodeWithText("Lint").performClick()
        assertEquals("lint", state.draft.action)
    }

    @Test
    fun aReadOnlyRunItsAgentWouldIgnoreIsPutRightInOneTap() {
        state = state.copy(
            draft = JobEditorDraft(readOnly = true),
            defaultAgent = "opencode",
            ignoresReadOnly = "opencode"
        )
        show()
        compose.onNodeWithText("Default · OpenCode").assertExists()
        compose.onNodeWithText(
            "OpenCode always runs with full access, so it can't run read only."
        ).assertExists()
        compose.onNodeWithText("Use Full access").performScrollTo().performClick()
        assertFalse(state.draft.readOnly)
    }

    @Test
    fun aLongProjectListCanBeSearched() {
        state = state.copy(projects = (1..9).map { EditorChoice("p$it", "Project $it") })
        show()
        compose.onNodeWithText("Find a project").performTextInput("project 7")
        compose.onNodeWithText("Project 1").assertDoesNotExist()
        compose.onNode(hasText("Project 7") and hasClickAction()).performClick()
        assertEquals(listOf("p7"), state.draft.targets)
    }

    @Test
    fun anActionHasNoCheckAfterwards() {
        state = state.copy(
            draft = JobEditorDraft(
                runMode = RunMode.Action,
                action = "test",
                targets = listOf("storefront")
            ),
            action = ActionField(
                project = "storefront",
                choices = listOf(EditorChoice("test", "test"))
            )
        )
        show()
        compose.onNodeWithText("Only when there's work (optional)").performScrollTo().assertExists()
        compose.onNodeWithText("Check the work afterwards (optional)").assertDoesNotExist()
    }
}
