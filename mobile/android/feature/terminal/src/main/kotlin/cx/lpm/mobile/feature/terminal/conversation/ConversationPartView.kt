package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal const val FOLDED_OUTPUT_LINES = 24

/**
 * What a tool call was given or returned, under its line. A long one stops at
 * [FOLDED_OUTPUT_LINES], fading out, and opens full screen. [ext] is the file's
 * extension, for a diff's syntax colours.
 */
@Composable
internal fun ConversationPartView(
    part: ConversationPart,
    ext: String,
    modifier: Modifier = Modifier,
    fold: Int = FOLDED_OUTPUT_LINES
) {
    var full by rememberSaveable { mutableStateOf(false) }
    val lines = remember(part.text) { part.text.split("\n") }
    val folds = part.style != ConversationPart.Style.Markdown && lines.size > fold
    val diff = if (part.style == ConversationPart.Style.Diff) {
        rememberParsedDiff(part.text, ext)?.takeIf { it.blocks.isNotEmpty() }
    } else {
        null
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (part.label.isNotEmpty()) {
            Text(
                text = part.label,
                style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
                color = LpmTheme.colors.secondaryLabel
            )
        }
        when (part.style) {
            ConversationPart.Style.Markdown -> MarkdownText(part.text)

            ConversationPart.Style.Code -> CodeBlock(lines, fold.takeIf { folds })

            ConversationPart.Style.Diff -> if (diff != null) {
                ConversationDiffView(
                    parsed = diff,
                    modifier = Modifier.fade(folds),
                    limit = fold.takeIf { folds }
                )
            } else {
                // Until it's parsed, and for one without hunks.
                CodeBlock(lines, fold.takeIf { folds })
            }
        }
        if (folds) {
            LinkButton(
                text = stringResource(R.string.conversation_show_all_lines, lines.size.toString()),
                onClick = { full = true },
                icon = painterResource(DesignR.drawable.ic_open_in_full),
                iconSize = 16.dp,
                color = LpmTheme.colors.secondaryLabel,
                textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
    if (full) ConversationOutputSheet(part, diff, onDismiss = { full = false })
}

/** [text] parsed and coloured off the main thread, as Git review does; null until then. */
@Composable
private fun rememberParsedDiff(text: String, ext: String): ParsedDiff? {
    val parsed by produceState<ParsedDiff?>(null, text, ext) {
        value = withContext(Dispatchers.Default) { ParsedDiff.parse(text, ext) }
    }
    return parsed
}

@Composable
private fun CodeBlock(lines: List<String>, fold: Int?) {
    val colors = LpmTheme.colors
    val folds = fold != null
    val shown = remember(lines, fold) {
        (if (fold != null) lines.take(fold) else lines).joinToString("\n")
    }
    SelectionContainer {
        Text(
            text = shown,
            modifier = Modifier
                .fillMaxWidth()
                .fade(folds)
                .background(
                    if (colors.isDark) {
                        Color.Black.copy(
                            alpha = 0.28f
                        )
                    } else {
                        colors.label.copy(alpha = 0.05f)
                    },
                    RoundedCornerShape(8.dp)
                )
                .padding(8.dp),
            style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
            color = colors.label
        )
    }
}

/** The folded edge fades, so it reads as more below. */
private fun Modifier.fade(folds: Boolean): Modifier = if (!folds) {
    this
} else {
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            drawRect(
                brush = Brush.verticalGradient(
                    0f to Color.Black,
                    0.7f to Color.Black,
                    1f to Color.Black.copy(alpha = 0.15f)
                ),
                blendMode = BlendMode.DstIn
            )
        }
}
