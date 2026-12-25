package cx.lpm.mobile.feature.projects.list

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UnfinishedSync
import cx.lpm.mobile.feature.projects.detail.ProjectDetailScreen
import cx.lpm.mobile.feature.projects.detail.ProjectDetailUiState
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class UnfinishedSyncTest {
    @get:Rule
    val compose = createComposeRule()

    private fun sync(state: UnfinishedSync.State, why: String = "") =
        UnfinishedSync("Mac Studio", state, why)

    private fun showRow(sync: UnfinishedSync?) = compose.setContent {
        LpmTheme {
            ProjectRow(project = project("web").copy(unfinishedSync = sync), onOpen = {})
        }
    }

    private fun showScreen(sync: UnfinishedSync) = compose.setContent {
        LpmTheme {
            ProjectDetailScreen(
                state = ProjectDetailUiState(
                    project = project("web").copy(unfinishedSync = sync),
                    title = "web",
                    tabs = emptyList()
                ),
                refreshing = false,
                onRefresh = {}
            )
        }
    }

    @Test
    fun theListSaysWhereItWaits() {
        showRow(sync(UnfinishedSync.State.Waiting))
        compose.onNodeWithText("Waiting for Mac Studio", useUnmergedTree = true).assertExists()
    }

    @Test
    fun theListSaysItIsStillArriving() {
        showRow(sync(UnfinishedSync.State.Arriving))
        compose.onNodeWithText("Still arriving from Mac Studio", useUnmergedTree = true)
            .assertExists()
    }

    @Test
    fun theProjectSaysWhyItStopped() {
        showScreen(sync(UnfinishedSync.State.Stopped, "Not enough disk space."))
        compose.onNodeWithText("Not finished, so files are missing. Not enough disk space.")
            .assertExists()
    }

    @Test
    fun aProjectWithNothingElseStillShowsIt() {
        val state = ProjectDetailUiState(project = project("web"), tabs = emptyList())
        assertTrue(state.isEmpty)
        val marked = project("web").copy(unfinishedSync = sync(UnfinishedSync.State.Waiting))
        assertFalse(state.copy(project = marked).isEmpty)
    }
}
