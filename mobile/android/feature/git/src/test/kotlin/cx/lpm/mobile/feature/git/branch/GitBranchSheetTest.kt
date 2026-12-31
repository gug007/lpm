package cx.lpm.mobile.feature.git.branch

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import java.time.Instant
import java.time.ZoneOffset
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class GitBranchSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(state: GitBranchUiState) = compose.setContent {
        LpmTheme {
            GitBranchSheet(
                state = state,
                onDismiss = { events += "cancel" },
                onNewBranch = { events += "new" },
                onCheckout = { events += "checkout ${it.id}" },
                onRetry = { events += "retry" }
            )
        }
    }

    private val branches = listOf(
        GitBranch("feat/x", "", ""),
        GitBranch("main", "", ""),
        GitBranch("main", "", "origin")
    )

    @Test
    fun localThenRemoteWithTheCurrentOneUntappable() {
        show(GitBranchUiState(branches = branches, current = "feat/x"))
        compose.onNodeWithText("Switch Branch").assertExists()
        compose.onNodeWithText("Local").assertExists()
        compose.onNodeWithText("Remote").assertExists()
        compose.onNodeWithText("origin").assertExists()
        compose.onNode(hasText("feat/x") and hasClickAction()).assertIsNotEnabled()
        compose.onNodeWithText("origin").performClick()
        compose.onNodeWithContentDescription("New branch").performClick()
        compose.onNodeWithText("Cancel").performClick()
        assertEquals(listOf("checkout origin/main", "new", "cancel"), events)
    }

    @Test
    fun searchingKeepsTheGroupsAndSaysWhenNothingFits() {
        show(GitBranchUiState(branches = branches, current = "feat/x"))
        compose.onNodeWithText("Search branches").performTextInput("MAI")
        compose.onNodeWithText("feat/x").assertDoesNotExist()
        compose.onNodeWithText("Local").assertExists()
        compose.onNodeWithText("Remote").assertExists()
        compose.onNodeWithText("MAI").performTextReplacement("feat")
        compose.onNodeWithText("feat/x").assertExists()
        compose.onNodeWithText("Remote").assertDoesNotExist()
        compose.onNodeWithText("feat").performTextReplacement("zzz")
        compose.onNodeWithText("No Results for “zzz”").assertExists()
    }

    @Test
    fun nothingCanBePickedWhileACheckoutRuns() {
        val withDev = branches + GitBranch("dev", "", "upstream")
        show(GitBranchUiState(branches = withDev, current = "feat/x", checkingOut = "main"))
        compose.onNode(hasText("upstream") and hasClickAction()).assertIsNotEnabled()
    }

    @Test
    fun nothingCanBePickedWhileTheListRefreshes() {
        show(GitBranchUiState(branches = branches, current = "feat/x", loading = true))
        compose.onNode(hasText("origin") and hasClickAction()).assertIsNotEnabled()
        compose.onNode(hasText("feat/x") and hasClickAction()).assertIsSelected()
        compose.onNode(hasText("origin") and hasClickAction()).assertIsNotSelected()
    }

    @Test
    fun loadingFailedAndEmptyStates() {
        show(GitBranchUiState())
        compose.onNodeWithText("Loading branches…").assertExists()
    }

    @Test
    fun aFailedLoadOffersRetry() {
        show(GitBranchUiState(error = "Couldn't load branches. Try again."))
        compose.onNodeWithText("Couldn't load branches").assertExists()
        compose.onNodeWithText("Retry").assertHasClickAction().performClick()
        assertEquals(listOf("retry"), events)
    }

    @Test
    fun noBranches() {
        show(GitBranchUiState(branches = emptyList()))
        compose.onNodeWithText("No branches").assertExists()
    }

    private val pull = GitBranchPull(
        "feat/x",
        42,
        "https://github.com/a/b/pull/42",
        "Two steps",
        GitBranchPull.State.Open
    )

    @Test
    fun aBranchShowsThePullRequestMadeFromIt() {
        show(
            GitBranchUiState(
                branches = branches,
                current = "main",
                pulls = mapOf("feat/x" to pull)
            )
        )
        compose.onNodeWithContentDescription(
            "Open pull request #42: Two steps",
            useUnmergedTree = true
        ).assertExists()
    }

    private fun ask(vararg agents: String) = compose.setContent {
        LpmTheme {
            BusySwitchAlert(
                branch = "main",
                agents = agents.toList(),
                onSwitch = { events += "switch" },
                onDismiss = { events += "dismiss" }
            )
        }
    }

    @Test
    fun aSwitchAsksWhileAnAgentWorks() {
        ask("Claude Code")
        compose.onNodeWithText("Switch while Claude Code is working?").assertExists()
        compose.onNodeWithText(
            "The files here become those of main, and its next edits land there."
        ).assertExists()
        compose.onNodeWithText("Switch").performClick()
        assertEquals("switch", events.first { it != "dismiss" })
    }

    @Test
    fun severalWorkingAgentsAreAllNamed() {
        ask("Claude Code", "Codex")
        compose.onNodeWithText("Switch while Claude Code and Codex are working?").assertExists()
        compose.onNodeWithText(
            "The files here become those of main, and their next edits land there."
        ).assertExists()
    }

    @Test
    fun commitDatesReadAsHowLongAgo() {
        val now = Instant.parse("2026-10-16T12:00:00Z")
        val utc = ZoneOffset.UTC
        assertEquals("2 days ago", branchSubtitle("2026-10-14T12:00:00Z", now, utc))
        assertEquals("3 hours ago", branchSubtitle("${now.epochSecond - 3 * 3_600}", now, utc))
        assertEquals("1 week ago", branchSubtitle("2026-10-06T12:00:00+00:00", now, utc))
        assertEquals("yesterday-ish", branchSubtitle("yesterday-ish", now, utc))
        assertEquals(null, branchSubtitle("  ", now, utc))
    }
}
