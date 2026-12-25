package cx.lpm.mobile.feature.git.issues

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.IssueStartPlace
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.WorktreeStart
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class IssueStartFromTest {
    @get:Rule
    val compose = createComposeRule()

    private val issue = RepoIssue(45, "Cart badge", emptyList(), branch = "45-cart-badge")
    private val picked = mutableListOf<GitBranch?>()

    private fun start(vararg branches: GitBranch) = WorktreeStart(
        GitSnapshot.parse(
            Json.parseToJsonElement(
                """{ "branch": "feat/billing", "defaultBranch": "main" }"""
            ).jsonObject
        ),
        branches.toList()
    )

    private fun form(state: IssueStartUiState) = compose.setContent {
        LpmTheme { IssueStartForm(issue, state) }
    }

    private val row get() = compose.onNode(hasText("Start from") and hasClickAction())

    @Test
    fun `the row names the branch and says what comes along`() {
        form(IssueStartUiState(canPickStart = true, start = start(GitBranch("main", "", ""))))
        row.assertIsEnabled()
        compose.onNodeWithText("feat/billing").assertExists()
        compose.onNodeWithText(
            "The branch you're on, so its commits come along. Pick main for separate work."
        ).assertExists()
    }

    @Test
    fun `nothing committed leaves nothing to pick`() {
        form(IssueStartUiState(canPickStart = true, start = start()))
        row.assertIsNotEnabled()
        compose.onNodeWithText(
            "Nothing is committed here yet, and a worktree needs a commit to start from."
        ).assertExists()
    }

    @Test
    fun `it is there only for a worktree on a Mac that takes it`() {
        form(IssueStartUiState(start = start(GitBranch("main", "", ""))))
        compose.onNodeWithText("Start from").assertDoesNotExist()
        compose.onNodeWithText("45-cart-badge").assertExists()
    }

    @Test
    fun `this checkout has no branch to start from`() {
        form(
            IssueStartUiState(
                form = IssueStartFields(place = IssueStartPlace.Here),
                canPickStart = true,
                start = start(GitBranch("main", "", ""))
            )
        )
        compose.onNodeWithText("Start from").assertDoesNotExist()
    }

    @Test
    fun `the list finds a branch, and the one you're on is nothing picked`() {
        val on = GitBranch("feat/billing", "", "")
        val main = GitBranch("main", "", "")
        compose.setContent {
            LpmTheme {
                StartFromPage(start(main, on), null, onPick = { picked += it }, onBack = {})
            }
        }
        compose.onNodeWithText("feat/billing").assertIsSelected().performClick()
        compose.onNode(hasSetTextAction()).performTextInput("MAI")
        compose.onNodeWithText("feat/billing").assertDoesNotExist()
        compose.onNodeWithText("main").performClick()
        assertEquals(listOf(null, main), picked)
    }
}
