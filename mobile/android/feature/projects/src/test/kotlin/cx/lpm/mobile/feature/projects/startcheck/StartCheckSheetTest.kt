package cx.lpm.mobile.feature.projects.startcheck

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.data.startcheck.StartCheckState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.HeldStart
import cx.lpm.mobile.core.model.StartItem
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class StartCheckSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val packages = StartItem(
        id = "packages:",
        title = "Packages aren't installed",
        detail = "dev needs them to run.",
        action = "Install",
        command = "npm install"
    )
    private val tool = StartItem(id = "tool:uv", title = "uv isn't installed")

    private val shown = mutableStateOf(StartCheckState())

    private fun show(state: StartCheckState) {
        shown.value = state
        compose.setContent {
            LpmTheme {
                StartCheckSheet(
                    held = shown.value.held!!,
                    state = shown.value,
                    onFix = { events += "fix ${it.id}" },
                    onCheckAgain = { events += "again" },
                    onStart = { events += "start" },
                    onDismiss = { events += "dismiss" }
                )
            }
        }
    }

    private fun held(vararg items: StartItem) =
        StartCheckState(held = HeldStart("portal", "Portal", items = items.toList()))

    @Test
    fun `each thing has its button, and one lpm can't sort out has none`() {
        show(held(packages, tool))
        compose.onNodeWithText("2 things to sort out before Portal can start").assertIsDisplayed()
        compose.onNodeWithText("npm install").assertExists()
        compose.onNodeWithText("uv isn't installed").assertExists()
        compose.onNodeWithText("Install").performScrollTo().performClick()
        compose.onNodeWithText("Check again").performScrollTo().performClick()
        assertEquals(listOf("fix packages:", "again"), events)
    }

    @Test
    fun `one at work says so and can be run again`() {
        show(held(packages.copy(started = true)))
        compose.onNodeWithText("1 thing to sort out before Portal can start").assertExists()
        compose.onNodeWithText("Started in a tab. This goes away once it's done.").assertExists()
        compose.onNodeWithText("Run again").assertExists()
    }

    @Test
    fun `an error shows under the list`() {
        show(held(packages).copy(error = "Open lpm on the Mac."))
        compose.onNodeWithText("Open lpm on the Mac.").assertExists()
    }

    @Test
    fun `start anyway turns into start once nothing is left`() {
        show(held(packages))
        compose.onNodeWithText("Start anyway").assertIsDisplayed()
        shown.value = held()
        compose.onNodeWithText("Portal is ready to start").assertIsDisplayed()
        compose.onNodeWithText("Start").performClick()
        compose.waitForIdle()
        assertEquals(listOf("start"), events)
    }
}
