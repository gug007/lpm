package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Service
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The service log's place as it grows and crashes, and the line over it. */
@RunWith(RobolectricTestRunner::class)
class ServiceLogsTest {
    @get:Rule
    val compose = createComposeRule()

    private val crashed = Service("worker", 0, exited = true, exitCode = 1)
    private val running = (1..60).joinToString("\n") { "job $it" }
    private val died = "$running\n\nTypeError: no total\n    at a.ts:1\n    at b.ts:2\n"
    private var state by mutableStateOf(ServiceLogsUiState(running = true, text = running))
    private val scroll = LogScroll(ScrollState(0))
    private val place: Int get() = compose.runOnIdle { scroll.state.value }
    private val end: Int get() = compose.runOnIdle { scroll.state.maxValue }

    private fun show() {
        compose.setContent {
            LpmTheme {
                Box(Modifier.size(320.dp, 200.dp).testTag("log")) { LogsText(state, scroll, {}) }
            }
        }
        compose.waitForIdle()
    }

    private fun crash(log: String = died) {
        state = ServiceLogsUiState(ended = crashed, text = log)
        compose.waitForIdle()
    }

    @Test
    fun aCrashIsReadFromItsLastError() {
        show()
        assertTrue(place > 0)
        assertEquals(end, place)
        crash(died + (1..40).joinToString("\n") { "bye $it" })
        val lines = 61
        val at = place
        assertTrue(at < end)
        assertEquals(lines * LINE, at.toFloat(), LINE)
    }

    @Test
    fun oneShortOfAScreenLeavesTheEndInView() {
        show()
        crash()
        compose.onNodeWithText("Copy log").assertIsDisplayed()
    }

    @Test
    fun aReaderWhoScrolledUpIsNotMoved() {
        show()
        compose.onNodeWithTag("log").performTouchInput { swipeDown() }
        val at = place
        assertTrue(at < end)
        crash()
        assertEquals(at, place)
        repeat(8) { compose.onNodeWithTag("log").performTouchInput { swipeUp() } }
        state = ServiceLogsUiState(running = true, text = "$died\n$running")
        compose.waitForIdle()
        assertEquals(end, place)
    }

    @Test
    fun aRunningServiceRestartsFromItsLog() {
        var restarts = 0
        var line by mutableStateOf(ServiceLogsUiState(running = true, canRestart = true))
        compose.setContent {
            LpmTheme { LogsStatusLine(Service("web", 3000), line, {}, onRestart = { restarts++ }) }
        }
        compose.onNodeWithText("Restart").performClick()
        assertEquals(1, restarts)
        line = line.copy(desired = true)
        compose.onNodeWithText("Starting…").assertIsDisplayed()
        compose.onNodeWithText("Restart").assertDoesNotExist()
        line = line.copy(desired = false)
        compose.onNodeWithText("Stopping…").assertIsDisplayed()
        line = ServiceLogsUiState(running = true)
        compose.onNodeWithText("Restart").assertDoesNotExist()
    }

    private companion object {
        const val LINE = 16.3f
    }
}
