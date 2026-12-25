package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class ServiceFormTest {
    @get:Rule
    val compose = createComposeRule()

    private var draft by mutableStateOf(ServiceDraft(env = listOf(EnvRow())))

    @Test
    fun envLinesPastedIntoKeyBecomeRows() {
        compose.setContent {
            LpmTheme {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    ServiceForm(
                        state = ServiceEditorUiState(draft = draft),
                        onEdit = { draft = it(draft) },
                        onDelete = {}
                    )
                }
            }
        }
        compose.onNodeWithText("Paste .env lines into KEY to add several at once.").assertExists()
        compose.onNode(hasText("KEY") and hasSetTextAction()).performScrollTo()
            .performTextInput("STRIPE_KEY=sk_test_123\nNAME=\"Acme Shop\"")
        compose.waitForIdle()
        assertEquals(
            listOf("STRIPE_KEY" to "sk_test_123", "NAME" to "Acme Shop"),
            draft.env.map { it.key to it.value }
        )
        compose.onNode(hasText("STRIPE_KEY") and hasSetTextAction()).assertExists()
        compose.onNode(hasText("NAME") and hasSetTextAction()).assertExists()
    }
}
