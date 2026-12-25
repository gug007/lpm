package cx.lpm.mobile.feature.projects.review

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ReviewThread
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PrReviewThreadRowTest {
    @get:Rule
    val compose = createComposeRule()

    private fun lines(count: Int) = (1..count).joinToString("\n") { "Line $it" }

    private fun show(vararg comments: Pair<String, String>) = compose.setContent {
        LpmTheme {
            PrReviewThreadRow(
                thread = ReviewThread(
                    id = "1",
                    path = "lib/pay.ts",
                    line = 18,
                    outdated = false,
                    url = "",
                    comments = comments.map { (author, body) ->
                        ReviewThread.Comment(author, body, "")
                    }
                ),
                busy = null,
                onOpen = {},
                onReply = {},
                onResolve = {}
            )
        }
    }

    @Test
    fun aCutCommentOpensAndCloses() {
        show("maria" to lines(6))
        compose.onNodeWithText("Show more").assertExists()
        compose.onNodeWithContentDescription("Show more of maria's comment").performClick()
        compose.onNodeWithText("Show less").assertExists()
        compose.onNodeWithContentDescription("Show less of maria's comment").performClick()
        compose.onNodeWithText("Show more").assertExists()
    }

    @Test
    fun aCommentShownWholeHasNothingToOpen() {
        show("maria" to lines(4), "theo" to lines(3))
        compose.onNodeWithText("Show more").assertDoesNotExist()
    }

    @Test
    fun aLongReplyOpensOnItsOwn() {
        show("maria" to "Return the error.", "theo" to lines(4))
        compose.onNodeWithContentDescription("Show more of theo's comment").performClick()
        compose.onNodeWithContentDescription("Show less of theo's comment").assertExists()
        compose.onNodeWithContentDescription("Show more of maria's comment").assertDoesNotExist()
    }
}
