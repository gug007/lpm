package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

private val PreviewShape = RoundedCornerShape(10.dp)

/**
 * The preview Claude draws beside a question's options, the highlighted one's, as it
 * draws it: its rows keep their width and scroll sideways rather than wrap.
 */
@Composable
internal fun AgentAskPreview(rows: List<String>, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val name = stringResource(R.string.ui_agent_ask_preview)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.03f), PreviewShape)
            .border(1.dp, colors.label.copy(alpha = 0.12f), PreviewShape)
            .semantics { contentDescription = name }
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        SelectionContainer {
            Text(
                text = rows.joinToString("\n"),
                style = LpmTheme.typography.caption1.copy(
                    fontFamily = FontFamily.Monospace,
                    lineHeight = 17.sp,
                    letterSpacing = 0.sp
                ),
                color = colors.secondaryLabel,
                softWrap = false
            )
        }
    }
}
