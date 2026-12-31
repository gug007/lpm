package cx.lpm.mobile.feature.config.dirs

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.DirListing
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class DirBrowserScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private var state by mutableStateOf(DirBrowserUiState())

    private fun show(first: DirBrowserUiState) {
        state = first
        compose.setContent {
            LpmTheme {
                DirBrowserScreen(
                    title = "Project folder",
                    state = state,
                    onOpen = { events += "open $it" },
                    onOpenChild = { events += "child $it" },
                    onPick = { events += "pick $it" },
                    onBack = { events += "back" },
                    onMakeDir = { events += "make $it" },
                    onForgetNewDirError = { state = state.copy(newDirError = null) },
                    onForgetError = { state = state.copy(error = null) }
                )
            }
        }
    }

    @Test
    fun aFolderListsItsChildrenAndHandsItsPathBack() {
        show(DirBrowserUiState(DirListing("/Users/demo", "/Users", listOf("Projects"))))
        compose.onNodeWithText("Project folder").assertExists()
        compose.onNodeWithText("/Users/demo").assertExists()
        compose.onNodeWithText("Up").performClick()
        compose.onNodeWithText("Projects").performClick()
        compose.onNodeWithText("Use This Folder").performClick()
        compose.onNodeWithContentDescription("Back").performClick()
        assertEquals(
            listOf("open /Users", "child Projects", "pick /Users/demo", "back"),
            events
        )
    }

    @Test
    fun aNewFolderIsNamedAndARefusedNameIsKept() {
        show(DirBrowserUiState(DirListing("/Users/demo", "/Users", listOf("Projects"))))
        compose.onNodeWithText("New Folder…").assertDoesNotExist()
        state = state.copy(canMakeDirs = true)
        compose.onNodeWithText("New Folder…").performClick()
        compose.onNodeWithText("New folder").assertExists()
        compose.onNodeWithText("Create").assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performTextInput("Projects")
        compose.onNodeWithText("Create").performClick()
        compose.onNodeWithText("New folder").assertDoesNotExist()

        state = state.copy(newDirError = "Projects already exists")
        compose.onNodeWithText("Projects already exists").assertExists()
        compose.onNode(hasSetTextAction()).assertTextContains("Projects")
        compose.onNodeWithText("Cancel").performClick()
        compose.onNodeWithText("New folder").assertDoesNotExist()
        assertEquals(listOf("make Projects"), events)
    }

    @Test
    fun aTypedPathOpensAndOneThatIsntThereIsKept() {
        show(DirBrowserUiState(DirListing("/Users/demo", "/Users", listOf("Projects"))))
        compose.onNodeWithText("Go to Folder…").performClick()
        compose.onNodeWithText("Open").assertIsNotEnabled()
        compose.onNode(hasSetTextAction()).performTextInput(" /srv/shop ")
        compose.onNodeWithText("Open").performClick()
        compose.onNodeWithText("Go to folder").assertDoesNotExist()

        state = state.copy(error = "cannot open /srv/shop: No such file or directory (os error 2)")
        compose.onNodeWithText("There is no folder /srv/shop on your Mac.").assertExists()
        compose.onNodeWithText("Can't open that folder").assertDoesNotExist()
        compose.onNodeWithText("Projects").assertExists()
        compose.onNodeWithText("Cancel").performClick()
        compose.onNodeWithText("Go to folder").assertDoesNotExist()
        compose.onNodeWithText("Can't open that folder").assertDoesNotExist()
        assertEquals(listOf("open /srv/shop"), events)
    }

    @Test
    fun anEmptyFolderSaysSoAndTheRootHasNoWayUp() {
        show(DirBrowserUiState(DirListing("/", null, emptyList())))
        compose.onNodeWithText("No folders here.").assertExists()
        compose.onNodeWithText("Up").assertDoesNotExist()
    }

    @Test
    fun nothingCanBePickedBeforeTheFirstListing() {
        show(DirBrowserUiState(loading = true))
        compose.onNodeWithText("Loading…").assertExists()
        compose.onNodeWithText("…").assertExists()
        compose.onNode(hasText("Use This Folder") and hasClickAction()).assertIsNotEnabled()
    }

    @Test
    fun aFolderThatWontOpenSaysWhy() {
        show(DirBrowserUiState(error = "Permission denied"))
        compose.onNodeWithText("Can't open that folder").assertExists()
        compose.onNodeWithText("Permission denied").assertExists()
    }
}
