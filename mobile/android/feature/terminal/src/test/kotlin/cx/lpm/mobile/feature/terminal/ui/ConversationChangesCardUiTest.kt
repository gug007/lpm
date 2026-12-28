package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationChangesCard
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What a reader opened in a turn's changed files stays open. */
@RunWith(RobolectricTestRunner::class)
class ConversationChangesCardUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val actions = ConversationActions(projectPath = { it.removePrefix("/p/") })
    private val changes = ConversationChanges(
        listOf("a.txt", "b.txt").map { name ->
            val edit = ConversationItem("edit-$name", ConversationItem.Kind.Text(""))
            ConversationChanges.File("/p/$name", name, 4, 2, false, edits = listOf(edit))
        }
    )

    private fun openFirst() {
        compose.onNodeWithText("Open Diff").assertDoesNotExist()
        compose.onAllNodesWithContentDescription("a.txt", substring = true).onFirst().performClick()
        compose.onNodeWithText("Open Diff").assertExists()
    }

    @Test
    fun `a file's diff is still open once it's scrolled back to`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                LazyColumn(Modifier.height(300.dp)) {
                    item { ConversationChangesCard(changes, actions) }
                    items(20) { Box(Modifier.fillMaxWidth().height(200.dp)) }
                }
            }
        }
        openFirst()
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(20)
        compose.onNodeWithText("Open Diff").assertDoesNotExist()
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(0)
        compose.onNodeWithText("Open Diff").assertExists()
    }

    @Test
    fun `a file's diff is still open once the phone is turned`() {
        val screen = StateRestorationTester(compose)
        screen.setContent {
            LpmTheme(darkTheme = true) { ConversationChangesCard(changes, actions) }
        }
        openFirst()
        screen.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("Open Diff").assertExists()
    }
}
