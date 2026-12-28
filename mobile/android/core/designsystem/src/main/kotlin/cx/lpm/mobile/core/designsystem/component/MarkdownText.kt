package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.MarkdownBlock.Kind
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The markdown lpm documents use, drawn natively (iOS `MarkdownText`): headings,
 * bullet, numbered and task lists, quotes, pipe tables, fenced code, rules, and inline
 * code, emphasis and links.
 * [speakingBlock] is the block being read aloud, washed in the tint; [spoken] marks the
 * sentence being read aloud in the tint and the word in it deeper. A long press
 * selects text unless [selectable] is off (where the press opens a menu instead).
 * [spanLink] names where a code or bold span goes, for the spans that go somewhere,
 * and where a link to the same place goes, and [onSpanLink] takes a tap there. [onLongPress] takes a held press, which then
 * doesn't open a link under it. While the message is read aloud, [onSpokenTap] takes a
 * quick tap on its words (a block and the character in its words), and each new
 * [followSpoken] brings what's spoken, its sentence or else its block, into view.
 * [labels]: the words are an agent's, whose paragraphs opening "Warning:" are callouts.
 * Given [ask], each next step the words end on has a button that asks for it. The menu
 * over selected words has [selectionOffers] too.
 */
@Composable
fun MarkdownText(
    text: String,
    modifier: Modifier = Modifier,
    speakingBlock: Int? = null,
    spoken: SpokenMark? = null,
    selectable: Boolean = true,
    spanLink: ((String) -> String?)? = null,
    onSpanLink: (String) -> Unit = {},
    onLongPress: (() -> Unit)? = null,
    run: ((String) -> Unit)? = null,
    onSpokenTap: ((block: Int, offset: Int) -> Unit)? = null,
    followSpoken: Int? = null,
    labels: Boolean = false,
    ask: ((String) -> Unit)? = null,
    selectionOffers: List<SelectionOffer> = emptyList()
) {
    val blocks = remember(text, labels) { MarkdownBlock.parse(text, labels) }
    val asks = ask != null
    val followUps = remember(blocks, asks) {
        if (asks) MarkdownFollowUps.items(blocks) else emptyMap()
    }
    val colors = LpmTheme.colors
    val code = SpanStyle(
        fontFamily = FontFamily.Monospace,
        fontSize = LpmTheme.typography.callout.fontSize,
        color = colors.tint
    )
    val link = SpanStyle(color = colors.tint)
    val open by rememberUpdatedState(onSpanLink)
    val named: ((String) -> LinkAnnotation?)? = remember(spanLink, link) {
        spanLink?.let { target ->
            val styles = TextLinkStyles(link.copy(textDecoration = TextDecoration.Underline))
            val annotate: (String) -> LinkAnnotation? = { name ->
                target(name)?.let { to -> LinkAnnotation.Clickable(to, styles) { open(to) } }
            }
            annotate
        }
    }
    val held by rememberUpdatedState(onLongPress)
    val hold = if (onLongPress == null) {
        Modifier
    } else {
        Modifier
            .pointerInput(Unit) { detectHold { held?.invoke() } }
            .semantics {
                onLongClick {
                    held?.invoke()
                    true
                }
            }
    }
    val content = @Composable {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            blocks.forEach { block ->
                // Code blocks paint their own background, so one being read tints itself.
                val highlight = if (block.id == speakingBlock && !block.isCode) {
                    colors.tint.copy(alpha = SPEAKING_ALPHA)
                } else {
                    Color.Transparent
                }
                val words = spoken?.takeIf { it.block == block.id }
                val follows = followSpoken?.takeIf { spoken == null && block.id == speakingBlock }
                val direction = remember(block) {
                    if (block.isCode) LayoutDirection.Ltr else readingDirection(block.text)
                }
                val view = @Composable {
                    CompositionLocalProvider(LocalLayoutDirection provides direction) {
                        MarkdownBlockView(
                            block,
                            code,
                            link,
                            named,
                            run,
                            words,
                            block.isCode && (block.id == speakingBlock || words != null),
                            followSpoken,
                            onSpokenTap,
                            spanLink,
                            open
                        )
                    }
                }
                val step = followUps[block.id]
                FollowedBlock(follows, Modifier.background(highlight, RoundedCornerShape(6.dp))) {
                    if (step != null && ask != null) MarkdownFollowUp(step, ask, view) else view()
                }
            }
        }
    }
    if (selectable) {
        MarkdownSelection(selectionOffers, modifier.then(hold).fillMaxWidth(), content)
    } else {
        Box(modifier.then(hold).fillMaxWidth()) { content() }
    }
}

@Composable
private fun MarkdownBlockView(
    block: MarkdownBlock,
    code: SpanStyle,
    link: SpanStyle,
    named: ((String) -> LinkAnnotation?)?,
    run: ((String) -> Unit)?,
    spoken: SpokenMark?,
    reading: Boolean,
    follow: Int?,
    onSpokenTap: ((block: Int, offset: Int) -> Unit)?,
    fileLink: ((String) -> String?)?,
    onFileLink: (String) -> Unit
) {
    val type = LpmTheme.typography
    val colors = LpmTheme.colors

    /** [lead]: what goes before the block's words, which reading aloud leaves out. */
    @Composable
    fun Words(
        style: TextStyle,
        modifier: Modifier = Modifier,
        lead: AnnotatedString? = null,
        color: Color = Color.Unspecified
    ) = MarkdownSpokenText(
        text = rememberInline(block.text, code, link, named, spoken, lead),
        style = if (color == Color.Unspecified) style else style.copy(color = color),
        block = block.id,
        modifier = modifier,
        sentence = spoken?.sentence?.plus(lead?.length),
        follow = follow,
        onSpokenTap = onSpokenTap,
        lead = lead?.length ?: 0
    )
    when (val kind = block.kind) {
        is Kind.Heading -> Words(
            headingStyle(kind.level),
            Modifier
                .fillMaxWidth()
                .padding(top = headingSpace(kind.level))
        )

        Kind.Paragraph -> Words(type.callout, Modifier.fillMaxWidth())

        is Kind.ListItem -> Row(
            Modifier.padding(start = 16.dp * kind.depth),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            val done = MarkdownBlock.task(kind.marker)
            if (done == null) {
                Text(
                    text = kind.marker,
                    style = type.callout.copy(fontFeatureSettings = "tnum"),
                    color = colors.secondaryLabel,
                    modifier = Modifier.alignByBaseline()
                )
            } else {
                // Centered on the first line of the words.
                Box(
                    Modifier.height(with(LocalDensity.current) { type.callout.lineHeight.toDp() }),
                    contentAlignment = Alignment.Center
                ) {
                    val box = if (done) {
                        R.drawable.ic_check_box_fill
                    } else {
                        R.drawable.ic_check_box_outline_blank
                    }
                    Icon(
                        painterResource(box),
                        contentDescription = if (done) "Done" else "Not done",
                        tint = if (done) colors.tint else colors.secondaryLabel,
                        modifier = Modifier.size(17.dp)
                    )
                }
            }
            Words(
                type.callout,
                Modifier
                    .weight(1f)
                    .alignByBaseline()
            )
        }

        is Kind.Callout -> {
            val callout = kind.kind
            val tint = callout.color(colors)
            val lead = remember(callout, tint) {
                buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = tint)) {
                        append(callout.label)
                    }
                    append(" ")
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // Centered on the first line of the words.
                Box(
                    Modifier.height(with(LocalDensity.current) { type.callout.lineHeight.toDp() }),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painterResource(callout.icon),
                        contentDescription = null,
                        tint = tint,
                        modifier = Modifier.size(15.dp)
                    )
                }
                Words(type.callout, Modifier.weight(1f), lead)
            }
        }

        Kind.Quote -> {
            val bar = colors.secondaryLabel.copy(alpha = QUOTE_BAR_ALPHA)
            Words(
                type.callout,
                Modifier
                    .fillMaxWidth()
                    .drawBehind {
                        val width = 3.dp.toPx()
                        val left = if (layoutDirection ==
                            LayoutDirection.Rtl
                        ) {
                            size.width - width
                        } else {
                            0f
                        }
                        drawRoundRect(
                            bar,
                            topLeft = Offset(left, 0f),
                            size = Size(width, size.height),
                            cornerRadius = CornerRadius(1.5.dp.toPx())
                        )
                    }
                    .padding(start = 13.dp),
                color = colors.secondaryLabel
            )
        }

        is Kind.Table -> MarkdownTableView(kind.table, block.text, code, link, named)

        is Kind.Code -> MarkdownCodeBlock(
            block.text,
            kind.language,
            kind.wraps,
            run = run,
            file = kind.file,
            link = fileLink,
            onLink = onFileLink,
            reading = reading
        )

        Kind.Rule -> Spacer(
            Modifier
                .padding(vertical = 2.dp)
                .fillMaxWidth()
                .height(1.dp)
                .background(colors.separator)
        )
    }
}

@Composable
private fun rememberInline(
    text: String,
    code: SpanStyle,
    link: SpanStyle,
    named: ((String) -> LinkAnnotation?)?,
    spoken: SpokenMark?,
    lead: AnnotatedString? = null
): AnnotatedString {
    val words = remember(text, code, link, named, lead) {
        val inline = markdownInline(text, code, link, named)
        lead?.plus(inline) ?: inline
    }
    val tint = LpmTheme.colors.tint
    val from = lead?.length ?: 0
    return remember(words, spoken, tint, from) {
        spoken?.let { words.marked(it, tint, from) } ?: words
    }
}

/**
 * The sentence being read aloud washed in the tint, and its word deeper; the words
 * start [from] characters in.
 */
private fun AnnotatedString.marked(spoken: SpokenMark, tint: Color, from: Int): AnnotatedString =
    buildAnnotatedString {
        append(this@marked)
        listOf(
            spoken.sentence to SPEAKING_ALPHA,
            spoken.word to WORD_ALPHA
        ).forEach { (range, alpha) ->
            if (range != null && range.max + from <= length) {
                addStyle(
                    SpanStyle(background = tint.copy(alpha = alpha)),
                    range.min + from,
                    range.max + from
                )
            }
        }
    }

/** The range moved [by] characters on. */
private operator fun TextRange.plus(by: Int?): TextRange =
    if (by == null || by == 0) this else TextRange(start + by, end + by)

/** How deep the tint washes what's being read aloud: a block, or a reply's sentence. */
internal const val SPEAKING_ALPHA = 0.14f
private const val WORD_ALPHA = 0.4f
private const val QUOTE_BAR_ALPHA = 0.45f

/** The words without their Markdown, a line a block (iOS `MarkdownText.plainText`). */
fun markdownPlainText(text: String): String =
    MarkdownBlock.parse(text).joinToString("\n") { block ->
        when (val kind = block.kind) {
            is Kind.Code -> block.text

            Kind.Rule -> ""

            is Kind.ListItem -> "  ".repeat(kind.depth) + kind.marker + " " +
                markdownInlineText(block.text)

            is Kind.Callout -> kind.kind.label + ": " + markdownInlineText(block.text)

            is Kind.Table -> (listOf(kind.table.header) + kind.table.rows)
                .joinToString("\n") { row -> row.joinToString("\t") { markdownInlineText(it) } }

            is Kind.Heading, Kind.Paragraph, Kind.Quote -> markdownInlineText(block.text)
        }
    }

@Composable
private fun headingStyle(level: Int): TextStyle {
    val type = LpmTheme.typography
    return when (level) {
        1 -> type.title2.copy(fontWeight = FontWeight.Bold)
        2 -> type.title3.copy(fontWeight = FontWeight.SemiBold)
        3 -> type.headline
        else -> type.callout.copy(fontWeight = FontWeight.SemiBold)
    }
}

/**
 * The room above a heading beyond what's between blocks, so a long answer's sections
 * stand apart.
 */
private fun headingSpace(level: Int): Dp = when {
    level <= 2 -> 14.dp
    level == 3 -> 8.dp
    else -> 4.dp
}
