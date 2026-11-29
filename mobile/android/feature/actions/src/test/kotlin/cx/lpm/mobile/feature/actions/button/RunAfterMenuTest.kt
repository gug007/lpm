package cx.lpm.mobile.feature.actions.button

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.canRunAfter
import cx.lpm.mobile.feature.actions.action
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class RunAfterMenuTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val lint = action(
        """{"name":"lint","label":"Lint","cmd":"npm run lint","inputs":[
           {"key":"fix","type":"radio",
            "options":[{"label":"Fix — write the changes","value":"yes"}]}]}"""
    )

    private val wait = RunAfterWait(
        project = "storefront",
        action = "lint",
        actionLabel = "Lint",
        on = "ciPassed",
        target = "main",
        label = "CI passes on main",
        chip = "after CI",
        now = "1 failed",
        inputValues = mapOf("fix" to "yes")
    )

    private fun show(waiting: Boolean) {
        compose.setContent {
            LpmTheme {
                DesktopActionButton(
                    lint,
                    ActionCallbacks(
                        run = { events += "run ${it.name}" },
                        edit = { events += "edit ${it.name}" },
                        runAfter = RunAfterCallbacks(
                            canWait = { it.canRunAfter },
                            wait = { if (waiting) wait else null },
                            pick = { events += "pick ${it.name}" },
                            runNow = { action, w ->
                                events += "now ${action.name} ${w.inputValues}"
                            },
                            dontRun = { events += "dont ${it.name}" }
                        )
                    )
                )
            }
        }
    }

    @Test
    fun aLongPressOffersRunAfterFirst() {
        show(waiting = false)
        compose.onNodeWithText("Lint").performTouchInput { longClick() }
        val first = compose.onNodeWithText("Run After…").fetchSemanticsNode().boundsInRoot.top
        val second = compose.onNodeWithText("Edit Action…").fetchSemanticsNode().boundsInRoot.top
        assertTrue("Run After… comes first", first < second)
        compose.onNodeWithText("Run After…").performClick()
        assertEquals(listOf("pick lint"), events)
    }

    @Test
    fun aWaitingButtonWearsItsChipAndATapOpensItsMenu() {
        show(waiting = true)
        compose.onNodeWithText("after CI").assertExists()
        compose.onNodeWithText("Lint").performClick()
        assertTrue("a tap doesn't run it: $events", events.isEmpty())
        compose.onNodeWithContentDescription("Runs after CI passes on main, 1 failed · Fix")
            .assertExists()
        compose.onNodeWithText("Run Now").performClick()
        assertEquals(listOf("now lint {fix=yes}"), events)
    }

    @Test
    fun dontRunEndsTheWait() {
        show(waiting = true)
        compose.onNodeWithText("Lint").performTouchInput { longClick() }
        compose.onNodeWithText("Wait for Something Else…").assertExists()
        compose.onNodeWithText("Don't Run").performClick()
        assertEquals(listOf("dont lint"), events)
    }
}
