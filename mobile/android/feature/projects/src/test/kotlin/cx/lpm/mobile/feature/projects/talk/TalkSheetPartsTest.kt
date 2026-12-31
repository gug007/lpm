package cx.lpm.mobile.feature.projects.talk

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.dictation.DictationMeter
import cx.lpm.mobile.core.data.dictation.DictationState
import cx.lpm.mobile.core.data.talk.TalkBase
import cx.lpm.mobile.core.data.talk.TalkPhase
import cx.lpm.mobile.core.data.talk.TalkState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentEffortOption
import cx.lpm.mobile.core.model.AgentModelOption
import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlace
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.ui.dictation.FieldDictation
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The sheet's changes said to a plan, answers, plans of several and the rows' new controls. */
@RunWith(RobolectricTestRunner::class)
class TalkSheetPartsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val projects = listOf(
        TalkChoice("api-gateway", "api-gateway"),
        TalkChoice("storefront", "Store"),
        TalkChoice("blog", "blog"),
        TalkChoice("mobile-app", "mobile-app")
    )
    private val agents = listOf(TalkChoice("claude", "Claude Code"), TalkChoice("codex", "Codex"))
    private val models = mapOf(
        "claude" to listOf(
            AgentModelOption("opus", "Opus", listOf(AgentEffortOption("high", "High"))),
            AgentModelOption("sonnet", "Sonnet", emptyList())
        )
    )
    private val services = mapOf("storefront" to listOf("web", "api", "worker"))

    private fun agent(
        project: String = "storefront",
        place: TalkPlace = TalkPlace.Here,
        model: String = ""
    ) = TalkPlan(
        project,
        place,
        agent = "claude",
        prompt = "Fix the badge",
        label = "",
        model = model
    )

    private val steps = TalkPlan(
        project = "",
        place = TalkPlace.Here,
        agent = "",
        prompt = "",
        label = "",
        kind = TalkKind.Steps,
        steps = listOf(
            TalkStep(TalkVerb.Restart, "storefront"),
            TalkStep(TalkVerb.Stop, "storefront")
        )
    )

    private fun planned(
        plan: TalkPlan,
        changeable: Boolean = false,
        candidates: List<String> = emptyList()
    ) = TalkState(
        changeable = changeable,
        open = true,
        phase = TalkPhase.Plan,
        text = "fix the badge",
        plan = plan,
        candidates = candidates
    )

    private fun show(talk: TalkState) = compose.setContent {
        LpmTheme {
            TalkSheetContent(
                state = TalkUiState(true, talk, projects, agents, models, services),
                dictation = FieldDictation(
                    state = DictationState(),
                    owner = TalkViewModel.DICTATION_OWNER,
                    meter = DictationMeter(),
                    start = { events += "dictate" },
                    stop = {},
                    cancel = {},
                    resend = {}
                ),
                actions = TalkSheetActions(
                    makePlan = { events += "make plan" },
                    edit = { events += "edit" },
                    close = { events += "close" },
                    cancel = { events += "cancel" },
                    askAgain = { events += "ask again" },
                    plan = TalkPlanActions(
                        setProject = { name, part -> events += "project $name $part" },
                        setLabel = { label, part -> events += "label $label $part" },
                        setModel = { value, part -> events += "model $value $part" },
                        setEffort = { value, part -> events += "effort $value $part" },
                        toggleStepService = { i, name, part -> events += "service $i $name $part" },
                        moveStep = { from, to, part -> events += "move $from $to $part" },
                        addStep = { part -> events += "add step $part" },
                        removeStep = { i, part -> events += "remove $i $part" },
                        dropPart = { events += "drop $it" },
                        startChange = { events += "change" },
                        approve = { events += "approve" }
                    )
                )
            )
        }
    }

    @Test
    fun theSentenceOffersAChangeOnlyWhereTheMacTakesOne() {
        show(planned(agent(), changeable = true))
        compose.onNodeWithText("“fix the badge”").assertExists()
        compose.onNodeWithContentDescription("Say what to change").performClick()
        assertEquals(listOf("change"), events)
    }

    @Test
    fun aMacThatCannotChangePlansOffersNoChange() {
        show(planned(agent()))
        compose.onNodeWithText("“fix the badge”").assertExists()
        compose.onNodeWithContentDescription("Say what to change").assertDoesNotExist()
    }

    @Test
    fun aChangedPlanSaysWhatChangedUnderTheSentence() {
        show(
            planned(agent(), changeable = true).copy(
                changes = listOf("use codex", "in a worktree"),
                changed = "Changed the agent"
            )
        )
        compose.onNodeWithText("Changed the agent").assertExists()
        compose.onNodeWithText("Changed: “use codex”").assertExists()
        compose.onNodeWithText("Changed: “in a worktree”").assertExists()
    }

    @Test
    fun sayingAChangeAsksWhatShouldChange() {
        val base = TalkBase("fix the badge", agent(), emptyList(), emptyList())
        show(
            TalkState(
                changeable = true,
                open = true,
                phase = TalkPhase.Ask,
                base = base,
                text = "use codex"
            )
        )
        compose.onNodeWithText("What should change?").assertExists()
        compose.onNodeWithText("Change the plan").assertIsEnabled().performClick()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("make plan", "cancel"), events)
    }

    @Test
    fun anEmptyChangeShowsHowToSayOne() {
        val base = TalkBase("fix the badge", agent(), emptyList(), emptyList())
        show(TalkState(changeable = true, open = true, phase = TalkPhase.Ask, base = base))
        compose.onNodeWithText(
            "Say what to change, like “use Codex” or “in a worktree”"
        ).assertExists()
        compose.onNodeWithText("Change the plan").assertIsNotEnabled()
    }

    @Test
    fun aChangeThatFailedGoesBackToThePlan() {
        val base = TalkBase("fix the badge", agent(), emptyList(), emptyList())
        show(
            TalkState(
                open = true,
                phase = TalkPhase.Failed(unsupported = false, "I didn't catch what to change."),
                text = "use kodeks",
                changes = listOf("in a worktree"),
                base = base
            )
        )
        compose.onNodeWithText("Change: “use kodeks”").assertExists()
        compose.onNodeWithText("Changed: “in a worktree”").assertDoesNotExist()
        compose.onNodeWithText("Back to the plan").performClick()
        compose.onNodeWithText("Edit").performClick()
        assertEquals(listOf("cancel", "edit"), events)
    }

    @Test
    fun anAnswerIsReadWithNothingToApprove() {
        show(
            TalkState(
                open = true,
                phase = TalkPhase.Answer,
                text = "what's running?",
                answer = TalkAnswer("1 running.", listOf("storefront: web, api."))
            )
        )
        compose.onNodeWithText("“what's running?”").assertExists()
        compose.onNodeWithText("1 running.").assertExists()
        compose.onNodeWithText("storefront: web, api.").assertExists()
        compose.onNodeWithText("Approve").assertDoesNotExist()
        compose.onNodeWithText("Ask something else").performClick()
        compose.onNodeWithText("Close").performClick()
        assertEquals(listOf("ask again", "close"), events)
    }

    @Test
    fun aPlanOfSeveralShowsEachPartUnderItsLine() {
        val plan = steps.copy(
            kind = TalkKind.Parts,
            steps = emptyList(),
            parts = listOf(steps, agent())
        )
        show(planned(plan))
        compose.onNodeWithText("Run these 2 things?").assertExists()
        compose.onNodeWithText("Services").assertExists()
        compose.onNodeWithText("Then · New agent").assertExists()
        compose.onNodeWithContentDescription("Drop part 1").assertExists()
        compose.onNodeWithContentDescription("Drop part 2").performClick()
        assertEquals(listOf("drop 1"), events)
    }

    @Test
    fun theProjectsASentenceCouldMeanAreATapEach() {
        show(
            planned(
                agent(project = ""),
                candidates = listOf("blog", "storefront", "api-gateway", "mobile-app")
            )
        )
        compose.onNodeWithText("Which project?").assertExists()
        compose.onNodeWithText("mobile-app").assertDoesNotExist()
        compose.onNodeWithText("Store").performClick()
        compose.onNodeWithText("Other…").performClick()
        compose.onNodeWithText("mobile-app").performClick()
        assertEquals(listOf("project storefront null", "project mobile-app null"), events)
    }

    @Test
    fun aCopyHasANameToChange() {
        show(planned(agent(place = TalkPlace.Copy)))
        compose.onNodeWithText("Name").assertExists()
        compose.onNodeWithText("Empty uses the default name").assertExists()
    }

    @Test
    fun aPlanInTheProjectHasNoName() {
        show(planned(agent()))
        compose.onNodeWithText("Name").assertDoesNotExist()
    }

    @Test
    fun anAgentWithModelsOffersThemAndTheModelsEfforts() {
        show(planned(agent(model = "opus")))
        compose.onNodeWithText("Opus").performClick()
        compose.onNodeWithText("Sonnet").performClick()
        compose.onNodeWithText("Default effort").performClick()
        compose.onNodeWithText("High").performClick()
        assertEquals(listOf("model sonnet null", "effort high null"), events)
    }

    @Test
    fun theDefaultModelHasNoEffortToPick() {
        show(planned(agent()))
        compose.onNodeWithText("Default model").assertExists()
        compose.onNodeWithText("Default effort").assertDoesNotExist()
    }

    @Test
    fun aStepPicksItsServicesMovesAndGoes() {
        show(planned(steps))
        compose.onAllNodesWithText("Change")[0].performClick()
        compose.onNodeWithText("Move up").assertIsNotEnabled()
        compose.onNodeWithText("Services").performClick()
        compose.onNodeWithText("api").performClick()
        compose.onNodeWithText("Every service").performClick()
        compose.onAllNodesWithText("Change")[1].performClick()
        compose.onNodeWithText("Move up").performClick()
        compose.onNodeWithContentDescription("Add a step").performClick()
        assertEquals(
            listOf("service 0 api null", "service 0 null null", "move 1 0 null", "add step null"),
            events
        )
    }
}
