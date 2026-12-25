package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopiesLeft
import cx.lpm.mobile.core.model.CopiesRequest
import cx.lpm.mobile.core.model.CopiesStopped
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.feature.projects.project
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CopiesStoppedAlertTest {
    @get:Rule
    val compose = createComposeRule()

    private val resumed = mutableListOf<CopiesLeft>()
    private var dismissed = 0

    private fun show(count: Int, left: Int, failed: Boolean): CopiesLeft {
        val request = CopiesRequest(project("web"), DuplicateOptions(count = count))
        val stopped = CopiesStopped("No space left", failed, CopiesLeft.of(request, left)!!)
        compose.setContent {
            LpmTheme {
                CopiesStoppedAlert(stopped, onResume = { resumed += it }, { dismissed++ })
            }
        }
        return stopped.left
    }

    @Test
    fun `none made offers to edit and try again`() {
        val left = show(count = 2, left = 2, failed = true)
        compose.onNodeWithText("Couldn't complete that").assertExists()
        compose.onNodeWithText("Edit and try again").performClick()
        assertEquals(listOf(left), resumed)
        assertEquals(1, dismissed)
    }

    @Test
    fun `some made offers the others`() {
        show(count = 3, left = 2, failed = false)
        compose.onNodeWithText("Heads up").assertExists()
        compose.onNodeWithText("Make the other 2").assertExists()
        compose.onNodeWithText("OK").performClick()
        assertEquals(emptyList<CopiesLeft>(), resumed)
    }

    @Test
    fun `one left isn't counted`() {
        show(count = 3, left = 1, failed = false)
        compose.onNodeWithText("Make the other one").assertExists()
    }
}
