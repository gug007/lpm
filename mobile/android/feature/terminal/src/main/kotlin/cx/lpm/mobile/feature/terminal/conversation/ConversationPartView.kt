package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LocalReaderToggles
import cx.lpm.mobile.core.designsystem.component.MarkdownCodeInfo
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.ui.codeGround
import cx.lpm.mobile.core.ui.diff.firstChangedLine
import cx.lpm.mobile.core.ui.rememberRiskTint
import cx.lpm.mobile.feature.terminal.R

internal const val FOLDED_OUTPUT_LINES = 24

/** How many lines of [part] its view leaves out until they're asked for. */
internal fun foldedAway(part: ConversationPart): Int =
    if (part.style == ConversationPart.Style.Markdown) {
        0
    } else {
        (part.text.count { it == '\n' } + 1 - FOLDED_OUTPUT_LINES).coerceAtLeast(0)
    }

/**
 * What a tool call was given or returned, under its line: words, code or output, or a
 * diff, under the [file] it's of when that's an edit's, with [onOpenPath] the way to it.
 * A long one stops at [FOLDED_OUTPUT_LINES], fading out, and opens full screen; with
 * [tail], a command's output, it shows its last lines instead, where it says how it went.
 * [ext] is the file's extension, for the full screen diff's syntax colours. One that came
 * cut says how much is missing at that side, and [rest] reads it. [titled], what it's under
 * already says what it is, so its label goes and Copy sits in its box. [command], it's one
 * the agent asks to run.
 */
@Composable
internal fun ConversationPartView(
    part: ConversationPart,
    ext: String,
    modifier: Modifier = Modifier,
    fold: Int = FOLDED_OUTPUT_LINES,
    tail: Boolean = false,
    file: ConversationDiffFile? = null,
    onOpenPath: (String) -> Unit = {},
    rest: ConversationPartRest? = null,
    titled: Boolean = false,
    command: Boolean = false
) {
    var full by rememberSaveable { mutableStateOf(false) }
    val load = rememberPartLoad()
    val toggles = LocalReaderToggles.current
    val wraps = remember(part) { part.offersWrap }
    val lines = remember(part.text) { part.text.split("\n") }
    val folds = part.style != ConversationPart.Style.Markdown && lines.size > fold
    // What's asked for is only the lines the phone has, when it's cut.
    val hidden = (lines.size - fold).takeIf { part.cut }
    val shown = remember(lines, folds, fold, tail) {
        when {
            !folds -> part.text
            tail -> lines.takeLast(fold).joinToString("\n")
            else -> lines.take(fold).joinToString("\n")
        }
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val bare = titled && part.style != ConversationPart.Style.Markdown
        if (part.label.isNotEmpty() && !bare) {
            PartLabel(part, load, rest, wraps = wraps && file == null)
        }
        val inPlace = part.style == ConversationPart.Style.Markdown
        val loaded = {
            if (inPlace) {
                toggles?.filled()
            } else {
                full = true
            }
            Unit
        }
        if (part.earlier > 0) {
            ConversationPartCut(part, rest, load, inPlace = inPlace, onLoad = loaded)
        }
        if (folds && tail) ShowAll(lines.size, hidden, tail = true) { full = true }
        if (part.style == ConversationPart.Style.Markdown) {
            MarkdownText(part.text)
        } else {
            val text = if (command) rememberRiskTint(shown) else AnnotatedString(shown)
            PartBox(part.style, text, folds, tail, file, wraps, onOpenPath) {
                if (bare && part.label.isNotEmpty()) {
                    PartCopy(part, load, rest, Modifier.padding(top = 2.dp, end = 2.dp))
                }
            }
        }
        if (folds && !tail) ShowAll(lines.size, hidden, tail = false) { full = true }
        if (part.earlier == 0) {
            ConversationPartCut(part, rest, load, inPlace = inPlace, onLoad = loaded)
        }
    }
    ConversationPartAlert(load)
    if (full) {
        ConversationOutputSheet(part, ext, tail = tail, rest = rest, onDismiss = { full = false })
    }
}

/** A line of it may run past the edge: only a diff's, as output already wraps. */
internal val ConversationPart.offersWrap: Boolean
    get() = style == ConversationPart.Style.Diff && MarkdownCodeInfo.diffOffersWrap(text)

/** A part's label, with a way to copy the whole of it when it's code or output. */
@Composable
private fun PartLabel(
    part: ConversationPart,
    load: ConversationPartLoad,
    rest: ConversationPartRest?,
    wraps: Boolean
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            text = part.label,
            modifier = Modifier.weight(1f),
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.secondaryLabel
        )
        if (wraps) ConversationWrapButton()
        if (part.style != ConversationPart.Style.Markdown) PartCopy(part, load, rest)
    }
}

/** Copies the whole of a part, reading the rest of one that's cut. */
@Composable
private fun PartCopy(
    part: ConversationPart,
    load: ConversationPartLoad,
    rest: ConversationPartRest?,
    modifier: Modifier = Modifier
) {
    CopyFlashButton(
        label = stringResource(R.string.conversation_copy_part, part.label),
        onCopy = { load.copy(part, rest, it::copy) },
        modifier = modifier,
        enabled = load.loading == null
    )
}

/** Opens all [lines], or says how many are [hidden] when they aren't all of them. */
@Composable
private fun ShowAll(lines: Int, hidden: Int?, tail: Boolean, onClick: () -> Unit) {
    LinkButton(
        text = when {
            hidden == null -> stringResource(
                R.string.conversation_show_all_lines,
                lines.toString()
            )

            tail -> pluralStringResource(R.plurals.conversation_show_earlier_lines, hidden, hidden)

            else -> pluralStringResource(R.plurals.conversation_show_later_lines, hidden, hidden)
        },
        onClick = onClick,
        icon = painterResource(DesignR.drawable.ic_open_in_full),
        iconSize = 16.dp,
        color = LpmTheme.colors.secondaryLabel,
        textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
    )
}

/**
 * Code, output or a diff on its ground, under its file's header when it's an edit's, with
 * [corner] beside its first line.
 */
@Composable
private fun PartBox(
    style: ConversationPart.Style,
    shown: AnnotatedString,
    folds: Boolean,
    tail: Boolean,
    file: ConversationDiffFile?,
    wraps: Boolean,
    onOpenPath: (String) -> Unit,
    corner: @Composable () -> Unit
) {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(8.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .fade(folds, tail)
            .clip(shape)
            .background(colors.codeGround, shape)
    ) {
        if (file != null) {
            ConversationDiffHeader(file, onOpenPath, wraps = wraps, changedAt = {
                if (style == ConversationPart.Style.Diff) firstChangedLine(shown.text) else 0
            })
            ConversationHairline()
        }
        Row {
            if (style == ConversationPart.Style.Diff) {
                ConversationFoldedDiff(shown.text, Modifier.weight(1f))
            } else {
                SelectionContainer(Modifier.weight(1f)) {
                    Text(
                        text = shown,
                        modifier = Modifier.fillMaxWidth().padding(8.dp),
                        style = LpmTheme.typography.footnote.copy(
                            fontFamily = FontFamily.Monospace
                        ),
                        color = colors.label
                    )
                }
            }
            corner()
        }
    }
}

/** The folded edge fades, so it reads as more below, or above when it's the end that shows. */
private fun Modifier.fade(folds: Boolean, tail: Boolean): Modifier = if (!folds) {
    this
} else {
    val brush = if (tail) {
        Brush.verticalGradient(
            0f to Color.Black.copy(alpha = 0.15f),
            0.3f to Color.Black,
            1f to Color.Black
        )
    } else {
        Brush.verticalGradient(
            0f to Color.Black,
            0.7f to Color.Black,
            1f to Color.Black.copy(alpha = 0.15f)
        )
    }
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            drawRect(brush = brush, blendMode = BlendMode.DstIn)
        }
}
