package cx.lpm.mobile.feature.projects.ci

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitMergeMethod
import cx.lpm.mobile.core.model.GitMergeOffer
import cx.lpm.mobile.core.model.GitMergeWatch
import cx.lpm.mobile.core.model.MergedPullRequest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class GitCreatedMergeTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private var state by mutableStateOf(GitChecksUiState())

    private fun ui(
        vararg states: CiCheck.State,
        number: Int = 42,
        watch: GitMergeWatch? = null,
        merged: MergedPullRequest? = null
    ) = GitChecksUiState(
        available = true,
        canMerge = true,
        canMergeWhenReady = true,
        merged = merged,
        checks = GitChecks(
            branch = "feat/x",
            pr = GitChecks.PullRequest(
                number,
                "https://github.com/o/r/pull/$number",
                "Checkout",
                merge = GitMergeOffer(
                    mergeable = "MERGEABLE",
                    state = "CLEAN",
                    review = "",
                    head = "4b8e2f1",
                    methods = GitMergeMethod.entries,
                    deletesBranch = false,
                    canBypass = false,
                    base = "main"
                )
            ),
            commit = null,
            checks = states.mapIndexed { i, s -> CiCheck("check $i", "CI", s, "") },
            fixPrompt = null,
            mergeWatch = watch
        )
    )

    private fun show(first: GitChecksUiState, offersSwitch: Boolean = true) {
        state = first
        compose.mainClock.autoAdvance = false
        compose.setContent {
            LpmTheme {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    GitCreatedMerge(
                        state,
                        "https://github.com/o/r/pull/42",
                        CiMergeActions(
                            mergeWhenReady = { method, delete, bypass ->
                                events += "wait ${method.wire} $delete $bypass"
                            },
                            reload = { events += "reload" },
                            switchToBase = { events += "switch $it" }
                        ),
                        offersSwitch = offersSwitch,
                        onShowChecks = { events += "checks" }
                    )
                }
            }
        }
        compose.mainClock.advanceTimeBy(100)
    }

    private fun change(next: GitChecksUiState) {
        state = next
        repeat(2) {
            compose.mainClock.advanceTimeBy(100)
            compose.waitForIdle()
        }
    }

    @Test
    fun withoutItsChecksYetItAsksInsteadOfOfferingToMerge() {
        show(ui())
        compose.onNodeWithText("Asking GitHub which checks will run").assertExists()
        compose.onNodeWithText("Merge #42").assertDoesNotExist()
        compose.mainClock.advanceTimeBy(3_000)
        assertEquals(listOf("reload", "reload"), events)
    }

    @Test
    fun oneThatTurnsOutToHaveNoChecksCanMerge() {
        show(ui())
        compose.mainClock.advanceTimeBy(16_000)
        compose.onNodeWithText("Asking GitHub which checks will run").assertDoesNotExist()
        compose.onNodeWithText("Merge #42").assertExists()
    }

    @Test
    fun runningChecksOfferToMergeOncePassed() {
        show(ui(CiCheck.State.PENDING))
        compose.onNodeWithText("1 running").performClick()
        compose.onNodeWithText("Merge When Checks Pass").performScrollTo().performClick()
        compose.mainClock.advanceTimeBy(100)
        assertEquals(listOf("reload", "checks", "wait squash true false"), events)

        val watch = GitMergeWatch(42, "Checkout", GitMergeMethod.SQUASH, true, false)
        change(ui(CiCheck.State.PENDING, watch = watch))
        compose.onNodeWithText("Merging when checks pass").assertExists()
        compose.onNodeWithText("You can close this sheet.", substring = true).assertExists()
    }

    @Test
    fun aFailingCheckPointsAtTheFixes() {
        show(ui(CiCheck.State.FAIL))
        compose.onNodeWithText("1 failing").assertExists()
        compose.onNodeWithText("Open the checks to see why, or to have an agent fix it.")
            .assertExists()
        compose.onNodeWithText("Merge #42").assertDoesNotExist()
    }

    @Test
    fun staysMergedAfterTheStoreForgets() {
        show(ui(CiCheck.State.PASS))
        change(ui(CiCheck.State.PASS, merged = MergedPullRequest(42, "Checkout", true)))
        compose.onNodeWithText("Merged #42").assertExists()
        change(GitChecksUiState(available = true, canMerge = true))
        compose.onNodeWithText("Merged #42").assertExists()
    }

    private fun mergedOnItsBranch() = ui(
        CiCheck.State.PASS,
        merged = MergedPullRequest(42, "Checkout", true, branch = "feat/x", base = "main")
    ).copy(baseSwitch = BaseSwitch(branch = "feat/x"))

    @Test
    fun onceMergedItOffersItsBaseBranch() {
        show(ui(CiCheck.State.PASS))
        change(mergedOnItsBranch())
        compose.onNodeWithText("Switch to main").performClick()
        assertEquals("switch main", events.last())
    }

    @Test
    fun aSheetWithItsOwnWayBackDoesntOfferASecond() {
        show(ui(CiCheck.State.PASS), offersSwitch = false)
        change(mergedOnItsBranch())
        compose.onNodeWithText("Merged #42").assertExists()
        compose.onNodeWithText("Switch to main").assertDoesNotExist()
    }

    @Test
    fun anotherBranchsPullRequestIsNotThisOne() {
        show(ui(CiCheck.State.PASS, number = 43))
        compose.mainClock.advanceTimeBy(16_000)
        compose.onNodeWithText("Merge #43").assertDoesNotExist()
    }

    @Test
    fun aMacThatCannotMergeShowsNothing() {
        show(ui(CiCheck.State.PASS).copy(canMerge = false))
        compose.onNodeWithText("Checks passed").assertDoesNotExist()
        assertEquals(emptyList<String>(), events)
    }
}
