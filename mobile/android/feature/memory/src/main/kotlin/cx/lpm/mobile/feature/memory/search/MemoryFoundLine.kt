package cx.lpm.mobile.feature.memory.search

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** The line of its text a session was found by, the words searched for standing out. */
@Composable
internal fun MemoryFoundLine(line: String, query: String, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Text(
        text = marked(line, query, colors.label),
        style = LpmTheme.typography.caption1,
        color = colors.secondaryLabel,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier
    )
}

private fun marked(line: String, query: String, color: Color): AnnotatedString =
    buildAnnotatedString {
        append(line)
        for (word in memoryWords(query)) {
            var at = line.indexOf(word, ignoreCase = true)
            while (at >= 0) {
                addStyle(SpanStyle(color, fontWeight = FontWeight.Bold), at, at + word.length)
                at = line.indexOf(word, at + word.length, ignoreCase = true)
            }
        }
    }
