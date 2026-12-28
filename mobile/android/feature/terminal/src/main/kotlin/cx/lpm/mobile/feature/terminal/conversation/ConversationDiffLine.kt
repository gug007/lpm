package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.selection.DisableSelection
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationDiffRow
import cx.lpm.mobile.core.model.ConversationDiffRow.Change

/**
 * One line of a diff, its number before it, tinted by how it changed, and the words that
 * changed marked darker when [span] says which (UTF-16 offsets into the line). Selecting
 * takes the code alone, without numbers or signs. With [wrap], a long line goes on under
 * its own code.
 */
@Composable
internal fun ConversationDiffLine(
    row: ConversationDiffRow,
    modifier: Modifier = Modifier,
    span: IntRange? = null,
    wrap: Boolean = false
) {
    val colors = LpmTheme.colors
    when (row) {
        is ConversationDiffRow.Hunk -> Band(
            ConversationDiffRow.hunkLabel(row.line, row.section),
            wrap,
            modifier.background(colors.label.copy(alpha = 0.06f))
        )

        is ConversationDiffRow.Note -> Band(row.text, wrap, modifier)

        is ConversationDiffRow.Code -> {
            val (tone, number) = when (row.change) {
                Change.Add -> colors.green.copy(alpha = 0.14f) to colors.green
                Change.Del -> colors.red.copy(alpha = 0.14f) to colors.red
                Change.Ctx -> Color.Transparent to colors.secondaryLabel
            }
            Row(modifier.fillMaxWidth().background(tone)) {
                DisableSelection {
                    Text(
                        text = (row.new ?: row.old)?.toString().orEmpty(),
                        modifier = Modifier.width(with(LocalDensity.current) { 30.sp.toDp() }),
                        style = diffStyle().copy(fontFeatureSettings = "tnum"),
                        color = number,
                        textAlign = TextAlign.End,
                        maxLines = 1,
                        softWrap = false
                    )
                    Text(
                        text = sign(row.change),
                        modifier = Modifier.padding(start = 10.dp),
                        style = diffStyle(),
                        color = colors.label,
                        maxLines = 1,
                        softWrap = false
                    )
                }
                Text(
                    text = marked(row, span),
                    modifier = Modifier
                        .then(if (wrap) Modifier.weight(1f) else Modifier)
                        .padding(end = 10.dp),
                    style = diffStyle(),
                    color = colors.label,
                    maxLines = if (wrap) Int.MAX_VALUE else 1,
                    softWrap = wrap
                )
            }
        }
    }
}

/** A diff's lines: small and monospaced. */
@Composable
internal fun diffStyle(): TextStyle =
    LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)

@Composable
private fun Band(text: String, wrap: Boolean, modifier: Modifier = Modifier) {
    DisableSelection {
        Text(
            text = text,
            modifier = modifier.fillMaxWidth().padding(horizontal = 10.dp),
            style = diffStyle(),
            color = LpmTheme.colors.secondaryLabel,
            maxLines = if (wrap) Int.MAX_VALUE else 1,
            softWrap = wrap
        )
    }
}

private fun sign(change: Change): String = when (change) {
    Change.Add -> "+ "
    Change.Del -> "− "
    Change.Ctx -> "  "
}

@Composable
private fun marked(row: ConversationDiffRow.Code, span: IntRange?): AnnotatedString {
    val colors = LpmTheme.colors
    val text = row.text
    val fits = span?.takeIf {
        it.first >= 0 && it.last < text.length && row.change != Change.Ctx
    }
    return buildAnnotatedString {
        val span = fits ?: run {
            append(text)
            return@buildAnnotatedString
        }
        val word = (if (row.change == Change.Add) colors.green else colors.red).copy(alpha = 0.32f)
        append(text.substring(0, span.first))
        withStyle(SpanStyle(background = word)) {
            append(text.substring(span.first, span.last + 1))
        }
        append(text.substring(span.last + 1))
    }
}
