package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import cx.lpm.mobile.core.designsystem.component.MarkdownCodeBlock
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.PromptChip
import cx.lpm.mobile.core.model.PromptPiece
import cx.lpm.mobile.core.model.PromptPieces
import cx.lpm.mobile.core.model.linkAddress

/** What a sent prompt's body does with what it names. */
internal class ConversationPromptLinks(
    val files: ConversationFileLinks = ConversationFileLinks(emptyList()),
    val onOpenPath: (String) -> Unit = {},
    /** The reply the lines quoted in this prompt came from. */
    val quoteSource: ((String) -> ConversationQuoteSource?)? = null,
    val onShowItem: ((String) -> Unit)? = null
)

/**
 * A sent prompt as it was written (ConversationPromptBody.tsx on the desktop): its
 * words with their links, a slash command in blue, code in a code block, quoted lines
 * as a quote and the mentions the composer chipped as chips.
 */
@Composable
internal fun ConversationPromptBody(
    text: String,
    modifier: Modifier = Modifier,
    links: ConversationPromptLinks = ConversationPromptLinks()
) {
    val parts = remember(text) { parts(PromptPieces.of(text)) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        parts.forEach { part ->
            when (val piece = part.singleOrNull()?.takeIf { it.isBlock }) {
                is PromptPiece.Code -> MarkdownCodeBlock(
                    piece.code,
                    piece.language,
                    wraps = piece.language.isEmpty()
                )

                is PromptPiece.Quote -> {
                    val find by rememberUpdatedState(links.quoteSource)
                    val source by remember(piece.text) {
                        derivedStateOf { find?.invoke(piece.text) }
                    }
                    ConversationPromptQuote(piece.text, source = source, onShow = links.onShowItem)
                }

                is PromptPiece.Block -> ConversationPromptChip(piece.chip)

                else -> Words(part, links)
            }
        }
    }
}

/** The pieces as drawn: runs of words, and each block on its own. */
private fun parts(pieces: List<PromptPiece>): List<List<PromptPiece>> {
    val out = mutableListOf<List<PromptPiece>>()
    val run = mutableListOf<PromptPiece>()
    for (piece in pieces) {
        if (!piece.isBlock) {
            run += piece
            continue
        }
        if (run.isNotEmpty()) out += run.toList()
        run.clear()
        out += listOf(piece)
    }
    if (run.isNotEmpty()) out += run.toList()
    return out
}

@Composable
private fun Words(run: List<PromptPiece>, links: ConversationPromptLinks) {
    val colors = LpmTheme.colors
    val open by rememberUpdatedState(links.onOpenPath)
    val text = remember(run, links.files, colors) {
        promptWords(run, links.files, colors.tint, colors.isDark) { open(it) }
    }
    val icons = remember(run, colors.isDark) {
        val kinds = run.filterIsInstance<PromptPiece.Mention>().map { it.chip.kind }.distinct()
        kinds.associate { kind ->
            iconKey(kind) to InlineTextContent(
                Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)
            ) {
                Icon(
                    painter = painterResource(kind.icon),
                    contentDescription = null,
                    tint = kind.hue.color(colors.isDark),
                    modifier = Modifier.fillMaxSize()
                )
            }
        }
    }
    Text(
        text = text,
        style = LpmTheme.typography.callout.copy(textDirection = TextDirection.ContentOrLtr),
        color = colors.label,
        inlineContent = icons
    )
}

private fun iconKey(kind: PromptChip.Kind) = "chip:${kind.name}"

/**
 * The words, with the pages they name opening in the browser and the files in the app
 * ([open]), a long path shown as its file's name.
 */
private fun promptWords(
    run: List<PromptPiece>,
    files: ConversationFileLinks,
    tint: Color,
    dark: Boolean,
    open: (String) -> Unit
): AnnotatedString = buildAnnotatedString {
    for (piece in run) {
        when (piece) {
            is PromptPiece.Text -> linked(piece.text, files, tint, open)

            is PromptPiece.Command -> withStyle(
                SpanStyle(
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Medium,
                    color = tint
                )
            ) { append(piece.name) }

            is PromptPiece.Mention -> {
                val chip = piece.chip
                appendInlineContent(iconKey(chip.kind))
                val style = SpanStyle(color = chip.hue.color(dark), fontWeight = FontWeight.Medium)
                val path = files.path(chip.sent.drop(1))
                    .takeIf { chip.kind == PromptChip.Kind.File }
                if (path != null) {
                    withLink(LinkAnnotation.Clickable(path, TextLinkStyles(style)) { open(path) }) {
                        append(" ${chip.label}")
                    }
                } else {
                    withStyle(style) { append(" ${chip.label}") }
                }
            }

            else -> Unit
        }
    }
}

private val PAGE = Regex("""https?://[^\s<>"'`]+""")
private val SCHEME = Regex("""^https?://""")

private fun AnnotatedString.Builder.linked(
    text: String,
    files: ConversationFileLinks,
    tint: Color,
    open: (String) -> Unit
) {
    var at = 0
    for (m in PAGE.findAll(text)) {
        val address = linkAddress(m.value)
        paths(text.substring(at, m.range.first), files, tint, open)
        val shown = address.replaceFirst(SCHEME, "").removeSuffix("/")
        val style = SpanStyle(color = tint, textDecoration = TextDecoration.Underline)
        withLink(LinkAnnotation.Url(address, TextLinkStyles(style))) { append(shown) }
        at = m.range.first + address.length
    }
    paths(text.substring(at), files, tint, open)
}

private fun AnnotatedString.Builder.paths(
    text: String,
    files: ConversationFileLinks,
    tint: Color,
    open: (String) -> Unit
) {
    var at = 0
    for (range in ConversationFileLinks.written(text)) {
        val written = text.substring(range)
        val path = files.path(written) ?: continue
        append(text.substring(at, range.first))
        val long = written.count { it == '/' } >= 2
        val shown = if (long) written.substringAfterLast('/') else written
        val style = SpanStyle(color = tint, fontFamily = FontFamily.Monospace)
        withLink(LinkAnnotation.Clickable(path, TextLinkStyles(style)) { open(path) }) {
            append(shown)
        }
        at = range.last + 1
    }
    append(text.substring(at))
}
