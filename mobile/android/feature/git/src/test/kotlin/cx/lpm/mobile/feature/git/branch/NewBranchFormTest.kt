package cx.lpm.mobile.feature.git.branch

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RepoIssue
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class NewBranchFormTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(
        name: String,
        issue: RepoIssue? = null,
        canPickIssue: Boolean = true,
        uncommitted: Int = 0
    ) = compose.setContent {
        LpmTheme {
            NewBranchForm(
                name = name,
                issue = issue,
                creating = false,
                canPickIssue = canPickIssue,
                from = "feat/checkout-redesign",
                uncommitted = uncommitted,
                actions = NewBranchActions(
                    openIssues = { events += "issues" },
                    clearIssue = { events += "clear" },
                    create = { events += "create" }
                )
            )
        }
    }

    @Test
    fun aBranchNeedsAName() {
        show("")
        compose.onNodeWithText("Create").assertIsNotEnabled()
        compose.onNodeWithText("From Issue…").performClick()
        assertEquals(listOf("issues"), events)
    }

    @Test
    fun itSaysWhatItStartsFrom() {
        show("")
        compose.onNodeWithText("Starts from feat/checkout-redesign and switches to it.")
            .assertExists()
    }

    @Test
    fun uncommittedFilesComeAlong() {
        show("", uncommitted = 4)
        compose.onNodeWithText(
            "Starts from feat/checkout-redesign and switches to it. " +
                "Your 4 uncommitted files come along."
        ).assertExists()
    }

    @Test
    fun oneForAnIssueSaysItsPullRequestClosesIt() {
        val issue = RepoIssue(
            number = 45,
            title = "Ship to several addresses",
            labels = emptyList(),
            branch = "45-ship-to-several-addresses"
        )
        show(issue.branch, issue)
        compose.onNodeWithText("Ship to several addresses").assertExists()
        compose.onNodeWithText("Its pull request closes #45.").assertExists()
        compose.onNodeWithText("From Issue…").assertDoesNotExist()
        compose.onNodeWithText("Create").assertIsEnabled().performClick()
        compose.onNodeWithContentDescription("Don't start from this issue").performClick()
        assertEquals(listOf("create", "clear"), events)
    }

    @Test
    fun aMacThatNamesNoIssuesOffersNone() {
        show("feat/x", canPickIssue = false)
        compose.onNodeWithText("From Issue…").assertDoesNotExist()
    }
}
