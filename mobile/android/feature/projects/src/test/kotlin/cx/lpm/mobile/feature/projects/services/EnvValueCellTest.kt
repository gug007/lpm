package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class EnvValueCellTest {
    @get:Rule
    val compose = createComposeRule()

    private val reference = "op://Dev/Stripe/key"
    private var row by mutableStateOf(EnvRow())

    private fun show(onValue: (String) -> Unit = { row = row.copy(value = it) }) =
        compose.setContent {
            LpmTheme {
                Column {
                    EnvValueCell(
                        project = "shop",
                        row = row,
                        onValue = onValue,
                        secrets = null
                    )
                    BasicTextField("", {}, Modifier.testTag("next"))
                }
            }
        }

    private val field get() = compose.onNode(hasSetTextAction() and !hasTestTag("next"))

    @Test
    fun aReferenceCanBeTypedToItsEnd() {
        show()
        field.performClick()
        reference.forEach { field.performTextInput(it.toString()) }
        field.assertTextContains(reference)
        assertEquals(reference, row.value)

        compose.onNodeWithTag("next").performClick()
        compose.onNodeWithText("Dev › Stripe › key").assertIsDisplayed()
    }

    @Test
    fun theKeyboardsDoneKeyFinishesTheReference() {
        show()
        field.performClick()
        reference.forEach { field.performTextInput(it.toString()) }
        field.performImeAction()
        compose.onNodeWithText("Dev › Stripe › key").assertIsDisplayed()
    }

    @Test
    fun keysAheadOfTheFormArentAPaste() {
        val sent = mutableListOf<String>()
        show { sent += it }
        field.performClick()
        compose.mainClock.autoAdvance = false
        "op://Dev".forEach { field.performTextInput(it.toString()) }
        sent.takeLast(2).forEach {
            compose.runOnUiThread { row = row.copy(value = it) }
            compose.mainClock.advanceTimeByFrame()
        }
        compose.mainClock.autoAdvance = true
        field.assertTextContains("op://Dev")
    }

    @Test
    fun aPastedReferenceShowsWhereItPoints() {
        show()
        field.performClick()
        field.performTextInput(reference)
        compose.onNodeWithText("Dev › Stripe › key").assertIsDisplayed()
    }
}
