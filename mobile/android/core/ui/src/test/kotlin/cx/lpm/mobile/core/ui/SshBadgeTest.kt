package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.width
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SshBadgeTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(width: Dp) = compose.setContent {
        LpmTheme {
            Box(Modifier.width(width)) {
                BarTitle(
                    name = "web",
                    git = null,
                    gitLoading = false,
                    stale = false,
                    sshHost = "deploy@staging"
                ) {}
            }
        }
    }

    private val isPlaced = SemanticsMatcher("is placed") { it.layoutInfo.isPlaced }

    private fun badge() = compose
        .onNode(
            hasContentDescription("Runs on staging over SSH") and isPlaced,
            useUnmergedTree = true
        )
        .assertIsDisplayed()
        .getUnclippedBoundsInRoot()

    @Test
    fun theServerIsSaidWithoutTheUser() {
        assertEquals("staging.internal", sshServer("deploy@staging.internal"))
        assertEquals("staging", sshServer("staging"))
    }

    @Test
    fun theServerSitsBesideTheNameWhileThereIsRoom() {
        show(300.dp)
        compose.onNodeWithText("web", useUnmergedTree = true).assertIsDisplayed()
        assertTrue(badge().width > 60.dp)
    }

    @Test
    fun theServerGivesWayToTheName() {
        show(70.dp)
        assertTrue(badge().width < 60.dp)
        assertTrue(badge().right <= 71.dp)
    }
}
