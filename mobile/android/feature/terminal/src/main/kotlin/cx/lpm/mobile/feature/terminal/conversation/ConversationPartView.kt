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
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import cx.lpm.mobile.feature.terminal.R

internal const val FOLDED_OUTPUT_LINES = 24

/**
 * What a tool call was given or returned, under its line: words, code or output, or a
 * diff, under the [file] it's of when that's an edit's, with [onOpenPath] the way to it.
 * A long one stops at [FOLDED_OUTPUT_LINES], fading out, and opens full screen. [ext] is
 * the file's extension, for the full screen diff's syntax colours.
 */
@Composable
internal fun ConversationPartView(
    part: ConversationPart,
    ext: String,
    modifier: Modifier = Modifier,
    fold: Int = FOLDED_OUTPUT_LINES,
    file: ConversationDiffFile? = null,
    onOpenPath: (String) -> Unit = {}
) {
    var full by rememberSaveable { mutableStateOf(false) }
    val lines = remember(part.text) { part.text.split("\n") }
    val folds = part.style != ConversationPart.Style.Markdown && lines.size > fold
    val shown = remember(lines, folds, fold) {
        if (folds) lines.take(fold).joinToString("\n") else part.text
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (part.label.isNotEmpty()) {
            Text(
                text = part.label,
                style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
                color = LpmTheme.colors.secondaryLabel
            )
        }
        if (part.style == ConversationPart.Style.Markdown) {
            MarkdownText(part.text)
        } else {
            PartBox(part.style, shown, folds, file, onOpenPath)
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
    if (full) ConversationOutputSheet(part, ext, onDismiss = { full = false })
}

/** Code, output or a diff on its ground, under its file's header when it's an edit's. */
@Composable
private fun PartBox(
    style: ConversationPart.Style,
    shown: String,
    folds: Boolean,
    file: ConversationDiffFile?,
    onOpenPath: (String) -> Unit
) {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(8.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .fade(folds)
            .clip(shape)
            .background(
                if (colors.isDark) {
                    Color.Black.copy(
                        alpha = 0.28f
                    )
                } else {
                    colors.label.copy(alpha = 0.05f)
                },
                shape
            )
    ) {
        if (file != null) {
            ConversationDiffHeader(file, onOpenPath)
            ConversationHairline()
        }
        if (style == ConversationPart.Style.Diff) {
            ConversationFoldedDiff(shown)
        } else {
            SelectionContainer {
                Text(
                    text = shown,
                    modifier = Modifier.fillMaxWidth().padding(8.dp),
                    style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = colors.label
                )
            }
        }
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
