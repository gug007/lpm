package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextIndent
import androidx.compose.ui.unit.em
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Monospaced output wrapped to the width it's given, the rest of a long line set in under its
 * start (iOS `WrappedLogText`). Its words select, and copy with the lines as they were printed.
 */
@Composable
fun WrappedLog(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LpmTheme.typography.caption1,
    color: Color = LpmTheme.colors.label
) {
    val runs = remember(text) { logRuns(text) }
    SelectionContainer(modifier) {
        Column {
            runs.forEach { run ->
                Text(
                    text = run.text,
                    style = style.copy(
                        fontFamily = FontFamily.Monospace,
                        textIndent = TextIndent(restLine = (run.hang * LETTER_EM).em)
                    ),
                    color = color
                )
            }
        }
    }
}

/** Lines that wrap to the same place, drawn as one text: [hang] letters in. */
internal data class LogRun(val text: String, val hang: Int)

/**
 * [text] in runs short enough to draw whole. A line too short to wrap goes with the ones over
 * it, so most output is one run.
 */
internal fun logRuns(text: String): List<LogRun> {
    val runs = mutableListOf<LogRun>()
    val lines = mutableListOf<String>()
    var hang: Int? = null
    fun close() {
        if (lines.isNotEmpty()) runs += LogRun(lines.joinToString("\n"), hang ?: LOG_HANG)
        lines.clear()
        hang = null
    }
    text.split('\n').forEach { line ->
        val own = if (line.length > NEVER_WRAPS) logHang(line) else null
        if (lines.size == RUN_LINES || (own != null && hang != null && own != hang)) close()
        lines += line
        hang = hang ?: own
    }
    close()
    return runs
}

/**
 * How many letters in the rest of [line] starts, a little past the line's own start; a deep one
 * goes no further, to keep room for the words.
 */
internal fun logHang(line: String): Int {
    val start = line.takeWhile(Char::isWhitespace).sumOf { if (it == '\t') TAB_LETTERS else 1 }
    return minOf(start, DEEPEST) + LOG_HANG
}

private const val LOG_HANG = 2
private const val DEEPEST = 8
private const val TAB_LETTERS = 4
private const val RUN_LINES = 100

/** Letters that fit across the narrowest phone at the usual text sizes. */
private const val NEVER_WRAPS = 30

/** How wide a letter of the monospaced font is. */
private const val LETTER_EM = 0.6f
