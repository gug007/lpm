package cx.lpm.mobile.core.ui.picture

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ChangedPicture
import cx.lpm.mobile.core.model.PictureReview
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ChangedPictureContentTest {
    @get:Rule
    val compose = createComposeRule()

    private val bitmap = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
    private val picked = mutableListOf<PictureCompare>()

    private fun shown(side: Float, bytes: Long, stamp: Long) =
        PictureVersion.Shown(bitmap.asImageBitmap(), Size(side, side), bytes, stamp)

    private fun show(
        old: PictureVersion,
        new: PictureVersion,
        way: PictureCompare = PictureCompare.Sides,
        oldPath: String? = null
    ) = compose.setContent {
        LpmTheme {
            ChangedPictureContent(
                ChangedPicture(
                    "web",
                    "public/logo.png",
                    "modified",
                    oldPath,
                    PictureReview.Working
                ),
                old,
                new,
                way,
                onWay = { picked += it }
            )
        }
    }

    @Test
    fun `both versions show with their dimensions and sizes`() {
        show(shown(96f, 2_111, 1), shown(144f, 3_775, 2))
        compose.onNodeWithText("Before").assertIsDisplayed()
        compose.onNodeWithText("96 × 96 · 2 KB", substring = true).assertIsDisplayed()
        compose.onNodeWithText("144 × 144 · 4 KB", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Swipe").performClick()
        assertEquals(listOf(PictureCompare.Swipe), picked)
    }

    @Test
    fun `swipe and fade put one over the other with a slider`() {
        show(shown(96f, 2_111, 1), shown(144f, 3_775, 2), PictureCompare.Swipe)
        compose.onNodeWithContentDescription("Where the old picture ends and the new begins")
            .assertIsDisplayed()
    }

    @Test
    fun `an added picture shows alone`() {
        show(PictureVersion.Absent, shown(96f, 2_111, 1))
        compose.onNodeWithText("Added").assertIsDisplayed()
        compose.onAllNodesWithText("Before").assertCountEquals(0)
        compose.onAllNodesWithText("Swipe").assertCountEquals(0)
    }

    @Test
    fun `a renamed picture that didn't change shows once`() {
        show(shown(96f, 2_111, 1), shown(96f, 2_111, 1), oldPath = "public/mark.png")
        compose.onNodeWithText("Same picture (was mark.png)").assertIsDisplayed()
        compose.onAllNodesWithText("Swipe").assertCountEquals(0)
    }

    @Test
    fun `a side that can't be shown says why`() {
        show(PictureVersion.Failed("Too large to show here (12 MB)"), shown(96f, 2_111, 1))
        compose.onNodeWithText("Too large to show here (12 MB)").assertIsDisplayed()
        compose.onAllNodesWithText("Swipe").assertCountEquals(0)
    }
}
