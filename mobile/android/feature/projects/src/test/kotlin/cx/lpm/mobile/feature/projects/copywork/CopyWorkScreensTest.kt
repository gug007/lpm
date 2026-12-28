package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyMerge
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.CopySetup
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CopyWorkScreensTest {
    @get:Rule
    val compose = createComposeRule()

    private val done = mutableListOf<String>()
    private val copy = project("shop-2", parent = "shop")
    private val merge = CopyMerge(into = "main", commits = 1, uncommitted = 0, open = false)

    private fun show(content: @Composable () -> Unit) =
        compose.setContent { LpmTheme { content() } }

    private fun setup(state: CopyWorkUiState) = show {
        CopySetupSection(
            setup = CopySetup("npm ci", System.currentTimeMillis() - 90_500),
            state = state,
            onShowOutput = { done += "output" },
            onStop = { done += "stop" }
        )
    }

    @Test
    fun `a setup says what it is, for how long, and stops`() {
        setup(CopyWorkUiState(canReadSetup = true))
        compose.onNodeWithText("Setting up this copy").assertIsDisplayed()
        compose.onNodeWithText("npm ci").assertIsDisplayed()
        compose.onNodeWithText("1m 30s").assertIsDisplayed()
        compose.onNodeWithText("Its services can start once this is done.").assertIsDisplayed()
        compose.onNodeWithText("Show Output").performClick()
        compose.onNodeWithText("Stop").performClick()
        assertEquals(listOf("output", "stop"), done)
    }

    @Test
    fun `a Mac that can't say what it prints has no buttons for it`() {
        setup(CopyWorkUiState())
        compose.onNodeWithText("Show Output").assertDoesNotExist()
        compose.onNodeWithText("Stop").assertDoesNotExist()
    }

    @Test
    fun `a setup being stopped can't be stopped twice`() {
        setup(CopyWorkUiState(canReadSetup = true, stopping = true))
        compose.onNodeWithText("Stopping…").assertIsNotEnabled()
    }

    @Test
    fun `the merge row opens only with something to merge`() {
        val state = CopyWorkUiState(copy = copy, originalLabel = "shop", merge = merge)
        show {
            Column {
                CopyMergeRow(state, onLook = {}, onOpen = { done += "open" })
                CopyMergeRow(
                    state.copy(originalLabel = "old", merge = merge.copy(commits = 0)),
                    onLook = {},
                    onOpen = {}
                )
                CopyMergeRow(
                    state.copy(originalLabel = "new", merging = true),
                    onLook = {},
                    onOpen = {}
                )
            }
        }
        compose.onNodeWithText("Merge into shop").assertIsEnabled().performClick()
        assertEquals(listOf("open"), done)
        compose.onNodeWithText("Merge into old").assertIsNotEnabled()
        compose.onNodeWithText("Up to date", substring = true).assertExists()
        compose.onNodeWithText("Merge into new").assertIsNotEnabled()
        compose.onNodeWithText("Merging…", substring = true).assertExists()
    }

    private fun outcome(outcome: CopyMergeOutcome, listed: Boolean = true) = show {
        CopyMergeOutcomeAlert(
            copy = copy,
            outcome = outcome,
            original = "shop",
            onOpenOriginal = { done += "open" }.takeIf { listed },
            onRemove = { done += "remove" },
            onDismiss = {}
        )
    }

    @Test
    fun `a merged copy can go`() {
        outcome(CopyMergeOutcome.Merged("1 file stays."))
        compose.onNodeWithText("Merged shop-2 into shop").assertIsDisplayed()
        compose.onNodeWithText("1 file stays.").assertIsDisplayed()
        compose.onNodeWithText("Open shop").assertIsDisplayed()
        compose.onNodeWithText("Remove copy").performClick()
        assertEquals(listOf("remove"), done)
    }

    @Test
    fun `conflicts are settled in the original`() {
        outcome(CopyMergeOutcome.Conflicts)
        compose.onNodeWithText("Conflicts in shop").assertIsDisplayed()
        compose.onNodeWithText(
            "The merge stopped at conflicts. Resolve them in shop's changes."
        ).assertIsDisplayed()
        compose.onNodeWithText("Remove copy").assertDoesNotExist()
        compose.onNodeWithText("Open shop").performClick()
        assertEquals(listOf("open"), done)
    }

    @Test
    fun `a merge that failed says why`() {
        outcome(CopyMergeOutcome.Failed("shop has changes that aren't committed."))
        compose.onNodeWithText("Couldn't merge into shop").assertIsDisplayed()
        compose.onNodeWithText("Open shop").assertDoesNotExist()
        compose.onNodeWithText("Done").assertIsDisplayed()
    }

    @Test
    fun `an original in the middle of a merge is left alone`() {
        show {
            CopyMergeQuestion(
                copy,
                merge.copy(open = true),
                "shop",
                onMerge = { done += "merge" },
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Merge").assertDoesNotExist()
        compose.onNodeWithText("OK").assertIsDisplayed()
    }

    @Test
    fun `the output stays up once the setup is over`() {
        show {
            CopySetupOutputSheet(
                state = CopyWorkUiState(ready = true, isOver = true),
                onRead = { done += "read" },
                onStopReading = {},
                onDismiss = {}
            )
        }
        compose.onNodeWithText("Setup output").assertIsDisplayed()
        compose.onNodeWithText("Nothing printed yet.").assertIsDisplayed()
        compose.onNodeWithText("The setup is over.").assertIsDisplayed()
        assertEquals(listOf("read"), done)
    }
}
