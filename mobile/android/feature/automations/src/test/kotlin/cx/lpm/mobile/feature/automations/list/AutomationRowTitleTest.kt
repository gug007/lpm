package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.format.AutomationTone
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

/** The name stays whole: the project goes under it once they don't fit on one line. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AutomationRowTitleTest {
    @get:Rule
    val compose = createComposeRule()

    private val name = "Nightly dependency bump"

    private fun show(width: Dp) = compose.setContent {
        LpmTheme {
            AutomationRowTitle(
                AutomationRowUi(
                    job = job(""""label":"$name""""),
                    scope = "saas-app",
                    status = "",
                    statusTone = AutomationTone.Green
                ),
                Modifier.width(width)
            )
        }
    }

    private fun nameLayout(): TextLayoutResult {
        val results = mutableListOf<TextLayoutResult>()
        val node = compose.onNodeWithText(name).fetchSemanticsNode()
        compose.runOnIdle {
            node.config[SemanticsActions.GetTextLayoutResult].action?.invoke(results)
        }
        return results.single()
    }

    private fun nameIsCut(): Boolean = nameLayout().let { it.isLineEllipsized(it.lineCount - 1) }

    private fun projectIsUnderTheName(): Boolean =
        compose.onNodeWithText("saas-app").getUnclippedBoundsInRoot().top >=
            compose.onNodeWithText(name).getUnclippedBoundsInRoot().bottom

    @Test
    fun theProjectSharesTheLineWhenBothFit() {
        show(320.dp)
        assertFalse(projectIsUnderTheName())
        assertEquals(1, nameLayout().lineCount)
    }

    @Test
    fun theProjectGoesUnderANameThatNeedsTheLine() {
        show(230.dp)
        assertTrue(projectIsUnderTheName())
        assertEquals(1, nameLayout().lineCount)
        assertFalse(nameIsCut())
    }

    @Test
    fun aNameTooLongForTheLineTakesTwo() {
        show(150.dp)
        assertTrue(projectIsUnderTheName())
        assertEquals(2, nameLayout().lineCount)
        assertFalse(nameIsCut())
    }
}
