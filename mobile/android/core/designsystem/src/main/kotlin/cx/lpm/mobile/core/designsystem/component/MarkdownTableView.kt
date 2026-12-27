package cx.lpm.mobile.core.designsystem.component

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.DisableSelection
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * A pipe table as the desktop draws one (iOS `MarkdownTableView`): the header in
 * semibold, a rule under each row, each column aligned as its delimiter row says, on a
 * faint card. Wider than the screen, it scrolls sideways rather than squeezing its columns.
 * Copy, right of its header row, takes the Markdown it was [written] as, and its cells for
 * a spreadsheet.
 */
@Composable
internal fun MarkdownTableView(
    table: MarkdownTable,
    written: String,
    code: SpanStyle,
    link: SpanStyle,
    named: ((String) -> LinkAnnotation?)?,
    modifier: Modifier = Modifier
) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Box(Modifier.weight(1f, fill = false).horizontalScroll(rememberScrollState())) {
            Grid(table, code, link, named)
        }
        DisableSelection {
            MarkdownCopyButton(
                label = stringResource(R.string.markdown_table_copy),
                clip = { ClipData.newHtmlText("table", written, table.html()) }
            )
        }
    }
}

@Composable
private fun Grid(
    table: MarkdownTable,
    code: SpanStyle,
    link: SpanStyle,
    named: ((String) -> LinkAnnotation?)?
) {
    val colors = LpmTheme.colors
    val callout = LpmTheme.typography.callout.copy(textDirection = TextDirection.ContentOrLtr)
    val lines = remember(table) { listOf(table.header) + table.rows }
    val columns = table.header.size
    Layout(
        content = {
            lines.forEachIndexed { row, cells ->
                cells.forEachIndexed { column, cell ->
                    Text(
                        text = remember(cell, code, link, named) {
                            markdownInline(cell, code, link, named)
                        },
                        style = if (row == 0) {
                            callout.copy(fontWeight = FontWeight.SemiBold)
                        } else {
                            callout
                        },
                        color = colors.label,
                        textAlign = table.aligns[column].textAlign,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                    )
                }
            }
            repeat(lines.size - 1) { Box(Modifier.background(colors.separator)) }
        },
        modifier = Modifier.background(
            colors.label.copy(alpha = CARD_ALPHA),
            RoundedCornerShape(8.dp)
        )
    ) { measurables, _ ->
        val cellMax = Constraints(maxWidth = CELL_MAX_WIDTH.dp.roundToPx())
        val cells = measurables.take(lines.size * columns).map { it.measure(cellMax) }
        val widths = IntArray(columns) { column ->
            lines.indices.maxOf { cells[it * columns + column].width }
        }
        val heights = lines.indices.map { row ->
            (0 until columns).maxOf { cells[row * columns + it].height }
        }
        val rule = 1.dp.roundToPx().coerceAtLeast(1)
        val width = widths.sum()
        val rules = measurables.drop(lines.size * columns).map {
            it.measure(Constraints.fixed(width, rule))
        }
        layout(width, heights.sum() + rule * rules.size) {
            var y = 0
            lines.indices.forEach { row ->
                var x = 0
                for (column in 0 until columns) {
                    val cell = cells[row * columns + column]
                    val room = widths[column] - cell.width
                    val shift = when (table.aligns[column]) {
                        MarkdownTable.Align.Leading -> 0
                        MarkdownTable.Align.Center -> room / 2
                        MarkdownTable.Align.Trailing -> room
                    }
                    cell.place(x + shift, y)
                    x += widths[column]
                }
                y += heights[row]
                rules.getOrNull(row)?.let {
                    it.place(0, y)
                    y += rule
                }
            }
        }
    }
}

private val MarkdownTable.Align.textAlign: TextAlign
    get() = when (this) {
        MarkdownTable.Align.Leading -> TextAlign.Start
        MarkdownTable.Align.Center -> TextAlign.Center
        MarkdownTable.Align.Trailing -> TextAlign.End
    }

private const val CELL_MAX_WIDTH = 260
private const val CARD_ALPHA = 0.05f
