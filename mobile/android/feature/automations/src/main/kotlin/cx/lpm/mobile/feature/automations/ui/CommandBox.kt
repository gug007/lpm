package cx.lpm.mobile.feature.automations.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.format.automationCommandPieces

/**
 * What a command printed, in fixed-width letters with its spaces and lines kept: a long
 * line scrolls sideways (iOS `AutomationCommandBox`).
 */
@Composable
fun CommandBox(text: String, modifier: Modifier = Modifier) {
    val pieces = remember(text) { automationCommandPieces(text) }
    val shape = RoundedCornerShape(12.dp)
    SelectionContainer(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(LpmTheme.colors.secondarySystemGroupedBackground)
            .border(1.dp, LpmTheme.colors.separator, shape)
    ) {
        Column(
            Modifier
                .horizontalScroll(rememberScrollState())
                .padding(12.dp)
        ) {
            pieces.forEach { piece ->
                Text(
                    text = piece,
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    softWrap = false
                )
            }
        }
    }
}
