package cx.lpm.mobile.core.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.pluralStringResource
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.delay

// The Mac makes room for the whole question almost at once, where it can.
private const val GROWS_MS = 1_500L

/** Says how much of a question's start its terminal has no room to draw. The iOS app's ConversationAskFolded. */
@Composable
internal fun AgentAskFolded(rows: Int) {
    var stays by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay(GROWS_MS)
        stays = true
    }
    if (!stays) return
    Text(
        text = pluralStringResource(R.plurals.ui_ask_folded, rows, rows),
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.orange
    )
}
