package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Under "needs you" when what the agent asks can't be read as a choice: how its screen
 * ends, enough to tell whether it can wait without opening the terminal: iOS
 * `ConversationScreenTail`.
 */
@Composable
internal fun ConversationScreenTail(lines: List<String>, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Text(
        text = lines.joinToString("\n"),
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(8.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
        color = colors.secondaryLabel
    )
}
