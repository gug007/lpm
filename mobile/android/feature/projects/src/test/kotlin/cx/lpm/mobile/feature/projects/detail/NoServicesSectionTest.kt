package cx.lpm.mobile.feature.projects.detail

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class NoServicesSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(removing: Boolean = false) = compose.setContent {
        LpmTheme {
            NoServicesSection(
                onAddService = { events += "add" },
                onJustTerminals = { events += "just terminals" },
                removing = removing
            )
        }
    }

    @Test
    fun saysNothingWasFoundAndOffersAServiceOrJustTerminals() {
        show()
        compose.onNodeWithText("No services found").assertExists()
        compose
            .onNodeWithText(
                "lpm looks for them in package.json, Procfile, compose and other project files."
            )
            .assertExists()
        compose.onNodeWithText("Add Service").performClick()
        compose.onNodeWithText("Just Terminals").performClick()
        assertEquals(listOf("add", "just terminals"), events)
    }

    @Test
    fun justTerminalsWaitsWhileTheMacRemovesThePlaceholder() {
        show(removing = true)
        compose.onNodeWithText("Just Terminals").assertIsNotEnabled()
    }
}
