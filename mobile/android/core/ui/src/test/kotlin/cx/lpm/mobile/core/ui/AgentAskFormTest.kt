package cx.lpm.mobile.core.ui

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.isSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextReplacement
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentDialogTab
import cx.lpm.mobile.core.model.AgentFormAction
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class AgentAskFormTest {
    @get:Rule
    val compose = createComposeRule()

    private val acts = mutableListOf<AgentFormAction>()
    private val picks = mutableListOf<String>()

    private val form = AgentDialog(
        id = "f-1",
        question = "How should the cart badge show progress?",
        details = emptyList(),
        options = listOf(
            AgentDialogOption("1", "Item count", "A bubble", typed = false, chosen = true),
            AgentDialogOption("2", "Checkout step", "Like 2/3", typed = false, selected = true)
        ),
        tabs = listOf(
            AgentDialogTab("Badge", done = true, current = true),
            AgentDialogTab("Motion", done = false, current = false),
            AgentDialogTab("Submit", done = true, current = false)
        ),
        preview = listOf("┌────┐", "│ 3  │", "└────┘"),
        note = "Match the header"
    )

    private fun show(
        dialog: AgentDialog = form,
        takesForm: Boolean = true,
        acting: Boolean = false
    ) = compose.setContent {
        LpmTheme {
            AgentAskCard(
                ask = AgentAsk(
                    AgentDialogRead("web", "t-1", "claude_code_t-1", 42, dialog),
                    acting = acting
                ),
                onPick = { option, _ -> picks += option.key },
                onOpen = {},
                agent = "Claude",
                onForm = if (takesForm) {
                    { acts += it }
                } else {
                    null
                },
                header = {}
            )
        }
    }

    private fun clickLabel(label: String) = SemanticsMatcher("click label $label") {
        it.config.getOrNull(SemanticsActions.OnClick)?.label == label
    }

    @Test
    fun aFormShowsItsTabsPreviewNoteAndAnswer() {
        show()
        compose.onNodeWithText("Badge").assert(isSelected())
        compose.onNodeWithText("Motion").assert(isSelected().not())
        compose.onNodeWithText("┌────┐\n│ 3  │\n└────┘").assertExists()
        compose.onNodeWithText("Note · Match the header").assertExists()
        compose.onNodeWithContentDescription("Option 1: Item count").assert(
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                "A bubble, Your answer"
            )
        )
        compose.onNodeWithContentDescription("Option 2: Checkout step").assert(
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                "Like 2/3, Highlighted"
            )
        )
        compose.onNodeWithText("Motion").assert(
            SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Not answered")
        )
    }

    @Test
    fun itsTabsAndButtonsMoveThroughTheForm() {
        show()
        compose.onNodeWithText("Motion").performClick()
        compose.onNodeWithContentDescription("Next question").performClick()
        compose.onNodeWithContentDescription("Previous question").performClick()
        compose.onNodeWithContentDescription("Preview the answer below").performClick()
        compose.onNodeWithContentDescription("Preview the answer above").performClick()
        compose.onNodeWithText("Cancel")
            .assert(clickLabel("Cancel the questions"))
            .performClick()
        assertEquals(
            listOf(
                AgentFormAction.Tab(1),
                AgentFormAction.Step(1),
                AgentFormAction.Step(-1),
                AgentFormAction.Move(1),
                AgentFormAction.Move(-1),
                AgentFormAction.Cancel
            ),
            acts
        )
        compose.onNodeWithContentDescription("Option 2: Checkout step").performClick()
        assertEquals(listOf("2"), picks)
    }

    @Test
    fun theNoteOpensPrefilledAndDoneKeepsIt() {
        show()
        compose.onNodeWithText("Note · Match the header").performClick()
        val field = compose.onNode(hasSetTextAction())
        field.assertTextEquals("Match the header")
        field.performTextReplacement("Use the brand color")
        field.performImeAction()
        assertEquals(listOf(AgentFormAction.Note("Use the brand color")), acts)
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
    }

    @Test
    fun theNoteClosesAsItWas() {
        show()
        compose.onNodeWithText("Note").performClick()
        compose.onNode(hasSetTextAction()).performTextReplacement("Something else")
        compose.onNodeWithContentDescription("Close the note").performClick()
        compose.onNode(hasSetTextAction()).assertDoesNotExist()
        compose.onNodeWithText("Note · Match the header").assertExists()
        assertEquals(emptyList<AgentFormAction>(), acts)
    }

    @Test
    fun whileAnActionIsOnItsWayTheFormWaits() {
        show(acting = true)
        compose.onNodeWithText("Motion").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Next question").assertIsNotEnabled()
        compose.onNodeWithContentDescription("Option 2: Checkout step").assertIsNotEnabled()
    }

    @Test
    fun aQuestionWithoutANoteOrPreviewOffersOnlyTheQuestionButtons() {
        show(form.copy(preview = null, note = null))
        compose.onNodeWithContentDescription("Next question").assertExists()
        compose.onNodeWithContentDescription("Preview the answer below").assertDoesNotExist()
        compose.onNodeWithText("Note").assertDoesNotExist()
    }

    @Test
    fun withoutFormActionsTheCardShowsOnlyTheQuestion() {
        show(takesForm = false)
        compose.onNodeWithText("Badge").assertDoesNotExist()
        compose.onNodeWithContentDescription("Next question").assertDoesNotExist()
        compose.onNodeWithText("Note · Match the header").assertDoesNotExist()
        compose.onNodeWithContentDescription("Option 1: Item count").assertExists()
    }
}
