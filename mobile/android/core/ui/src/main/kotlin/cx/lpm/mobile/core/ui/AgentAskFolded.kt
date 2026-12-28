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
import cx.lpm.mobile.core.model.AgentDialog
import kotlinx.coroutines.delay

// The Mac makes room for the whole question almost at once, where it can.
private const val GROWS_MS = 1_500L

/**
 * Says how much of a question's start, and how many of its answers, its terminal has no
 * room to draw. The iOS app's ConversationAskFolded.
 */
@Composable
internal fun AgentAskFolded(dialog: AgentDialog) {
    val folded = dialog.folded
    val unlisted = dialog.unlisted
    if (folded + unlisted == 0) return
    var stays by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay(GROWS_MS)
        stays = true
    }
    if (!stays) return
    Text(
        text = listOfNotNull(
            pluralStringResource(R.plurals.ui_ask_folded, folded, folded).takeIf { folded > 0 },
            pluralStringResource(R.plurals.ui_ask_unlisted, unlisted, unlisted)
                .takeIf { unlisted > 0 }
        ).joinToString(" "),
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.orange
    )
}
