package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import cx.lpm.mobile.core.designsystem.component.CodeWrap
import cx.lpm.mobile.core.designsystem.component.LocalCodeWrap
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.conversation.ConversationFoldedDiff
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ConversationDiffWrapTest {
    @get:Rule
    val compose = createComposeRule()

    private fun height(text: String) =
        compose.onNodeWithText(text, substring = true).getUnclippedBoundsInRoot().height

    @Test
    fun `with Wrap on, the section line wraps like the code`() {
        val on = mutableStateOf(false)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalCodeWrap provides CodeWrap(on.value) {}) {
                    ConversationFoldedDiff(DIFF, Modifier.width(200.dp))
                }
            }
        }
        val section = height("CheckoutForm")
        val code = height("createPaymentIntent")

        on.value = true

        assertTrue(height("CheckoutForm") > section)
        assertTrue(height("createPaymentIntent") > code)
    }

    private companion object {
        const val DIFF =
            "@@ -36,1 +36,1 @@ export function CheckoutForm({ cart, onDone }: Props) {\n" +
                "-  const charge = null;\n" +
                "+  const charge = await createPaymentIntent(cart, { retries: 3 });\n"
    }
}
