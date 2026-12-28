package cx.lpm.mobile.feature.projects.remove

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.feature.projects.gitFile
import cx.lpm.mobile.feature.projects.gitSnapshot
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class RemoveCopiesSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private val done = mutableListOf<String>()

    private fun snapshot(only: OnlyHere, vararg changed: String) =
        gitSnapshot(only, changed.map { gitFile(it) })

    private fun copy(name: String, s: GitSnapshot?, checking: Boolean = false) =
        CopyRemoval(project(name, parent = "shop"), s, checking, original = "shop")

    private fun show(state: RemoveCopiesUiState) = compose.setContent {
        LpmTheme {
            RemoveCopiesSheet(
                state = state,
                onToggle = { done += "toggle ${it.name}" },
                onKeepBranch = { done += "keep $it" },
                onReview = { done += "review" },
                onConfirm = { done += "confirm" },
                onRemove = { done += "remove" },
                onDismiss = {}
            )
        }
    }

    @Test
    fun `Remove waits for the look`() {
        show(RemoveCopiesUiState(listOf(copy("a", null, checking = true))))
        compose.onNodeWithText("Remove duplicate?").assertIsDisplayed()
        compose.onNodeWithText("Checking for unsaved work…").assertIsDisplayed()
        compose.onNodeWithText("Remove").assertIsNotEnabled()
    }

    @Test
    fun `a copy's own work is listed, and its changes open`() {
        val s = snapshot(OnlyHere(0, 0, head = "abc"), "src/a.ts")
        show(RemoveCopiesUiState(listOf(copy("a", s)), holds = false))
        compose.onNodeWithText("Work that exists only here").assertIsDisplayed()
        compose.onNodeWithText("1 changed file not committed").assertIsDisplayed()
        compose.onNodeWithText("src/a.ts").assertIsDisplayed()
        compose.onNodeWithText("Keep its branch").assertDoesNotExist()
        compose.onNodeWithText("Review Changes").performClick()
        compose.onNodeWithText("Remove").assertIsEnabled().performClick()
        compose.waitForIdle()
        assertEquals(listOf("review", "confirm", "remove"), done)
    }

    @Test
    fun `a worktree's branch can stay`() {
        val s = snapshot(OnlyHere(2, 0, head = "abc", branch = "lpm/a"))
        val tree = copy("a", s).let { it.copy(project = it.project.copy(worktree = true)) }
        show(RemoveCopiesUiState(listOf(tree.copy(keepsBranch = true)), holds = false))
        compose.onNodeWithText("lpm/a").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("2 commits found nowhere else stay in shop.").assertExists()
        compose.onNodeWithContentDescription("Keep its branch").performScrollTo().performClick()
        assertEquals(listOf("keep false"), done)
    }

    @Test
    fun `each of several has a tick`() {
        val copies = listOf(
            copy("a", snapshot(OnlyHere(0, 0, head = "abc"))),
            copy("b", snapshot(OnlyHere(1, 0, head = "abc"))),
            copy("c", snapshot(OnlyHere(0, 0, head = "abc")))
        )
        show(RemoveCopiesUiState(copies, spared = setOf("c"), holds = false))
        compose.onNodeWithText("Remove 2 duplicates?").assertIsDisplayed()
        compose.onNodeWithText("Remove 2").assertIsEnabled()
        compose.onNodeWithText("1 of 2 has unsaved work").assertIsDisplayed()
        compose.onNode(hasText("c") and hasClickAction()).assertIsNotSelected()
        compose.onNode(hasText("1 commit found nowhere else") and hasClickAction())
            .assertIsSelected()
            .performClick()
        assertEquals(listOf("toggle b"), done)
        compose.onNodeWithText(
            "This deletes 2 copies and their folders from disk. This can't be undone."
        ).assertExists()
    }
}
