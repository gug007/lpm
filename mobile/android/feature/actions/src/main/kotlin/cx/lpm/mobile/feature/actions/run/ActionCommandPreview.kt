package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmColors
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ActionCommand
import cx.lpm.mobile.feature.actions.R

/**
 * What an action's form runs, filled in as its questions are answered (iOS
 * `ActionCommandPreview`, the desktop's CommandPreview).
 */
@Composable
internal fun ActionCommandPreview(parts: List<ActionCommand.Part>, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    ListSection(
        modifier = modifier,
        header = stringResource(R.string.actions_runs_command),
        headerStyle = ListHeaderStyle.Title
    ) {
        ListRow {
            SelectionContainer(Modifier.fillMaxWidth()) {
                Text(
                    text = buildAnnotatedString {
                        parts.forEach { part ->
                            withStyle(SpanStyle(color = colors.of(part.from))) { append(part.text) }
                        }
                    },
                    style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
                )
            }
        }
    }
}

private fun LpmColors.of(from: ActionCommand.From): Color = when (from) {
    ActionCommand.From.Command -> label
    ActionCommand.From.Answer -> if (isDark) AnswerDark else AnswerLight
    ActionCommand.From.Question -> secondaryLabel
}

private val AnswerLight = Color(0xFF155E75)
private val AnswerDark = Color(0xFF22D3EE)
