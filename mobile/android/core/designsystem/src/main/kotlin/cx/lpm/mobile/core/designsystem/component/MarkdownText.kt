package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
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
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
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
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownBlock.Kind
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The markdown lpm documents use, drawn natively (iOS `MarkdownText`): headings,
 * bullet and numbered lists, fenced code, rules, and inline code, emphasis and links.
 * [speakingBlock] is the block being read aloud, washed in the tint; [spoken] marks the
 * sentence being read aloud in the tint and the word in it deeper. A long press
 * selects text unless [selectable] is off (where the press opens a menu instead).
 * [spanLink] names where a code or bold span goes, for the spans that go somewhere,
 * and where a link to the same place goes, and [onSpanLink] takes a tap there. [onLongPress] takes a held press, which then
 * doesn't open a link under it. While the message is read aloud, [onSpokenTap] takes a
 * quick tap on its words (a block and the character in its words), and each new
 * [followSpoken] brings what's spoken, its sentence or else its block, into view.
 * [labels]: the words are an agent's, whose paragraphs opening "Warning:" are callouts.
 * Given [ask], each next step the words end on has a button that asks for it.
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
    ask: ((String) -> Unit)? = null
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
                // Code blocks paint their own background and are never spoken.
                val highlight = if (block.id == speakingBlock && !block.isCode) {
                    colors.tint.copy(alpha = SPEAKING_ALPHA)
                } else {
                    Color.Transparent
                }
                val words = spoken?.takeIf { it.block == block.id }
                val follows = followSpoken?.takeIf { spoken == null && block.id == speakingBlock }
                val view = @Composable {
                    MarkdownBlockView(
                        block,
                        code,
                        link,
                        named,
                        run,
                        words,
                        followSpoken,
                        onSpokenTap,
                        spanLink,
                        open
                    )
                }
                val step = followUps[block.id]
                FollowedBlock(follows, Modifier.background(highlight, RoundedCornerShape(6.dp))) {
                    if (step != null && ask != null) MarkdownFollowUp(step, ask, view) else view()
                }
            }
        }
    }
    if (selectable) {
        SelectionContainer(modifier.then(hold).fillMaxWidth(), content = content)
    } else {
        Box(modifier.then(hold).fillMaxWidth()) { content() }
    }
}

/**
 * A press held in place, seen before the links under it: a link opens on release
 * however long it was held, so the rest of a held press is kept from it.
 */
private suspend fun PointerInputScope.detectHold(onHold: () -> Unit) {
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        val ended = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
            endsEarly(down, viewConfiguration.touchSlop)
        }
        if (ended != null) return@awaitEachGesture
        onHold()
        do {
            val event = awaitPointerEvent(PointerEventPass.Initial)
            event.changes.forEach { it.consume() }
        } while (event.changes.any { it.pressed })
    }
}

/** The press lifted or moved off before it was held: true when it does. */
private suspend fun AwaitPointerEventScope.endsEarly(
    down: PointerInputChange,
    slop: Float
): Boolean {
    while (true) {
        val change =
            awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.id == down.id }
                ?: return true
        if (!change.pressed || (change.position - down.position).getDistance() > slop) return true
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
    follow: Int?,
    onSpokenTap: ((block: Int, offset: Int) -> Unit)?,
    fileLink: ((String) -> String?)?,
    onFileLink: (String) -> Unit
) {
    val type = LpmTheme.typography
    val colors = LpmTheme.colors

    /** [lead]: what goes before the block's words, which reading aloud leaves out. */
    @Composable
    fun Words(style: TextStyle, modifier: Modifier = Modifier, lead: AnnotatedString? = null) =
        MarkdownSpokenText(
            text = rememberInline(block.text, code, link, named, spoken, lead),
            style = style,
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
                .padding(top = if (kind.level <= 2) 8.dp else 2.dp)
        )

        Kind.Paragraph -> Words(type.callout, Modifier.fillMaxWidth())

        is Kind.ListItem -> Row(
            Modifier.padding(start = 16.dp * kind.depth),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Text(
                text = kind.marker,
                style = type.callout.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel,
                modifier = Modifier.alignByBaseline()
            )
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

        is Kind.Code -> MarkdownCodeBlock(
            block.text,
            kind.language,
            kind.wraps,
            run = run,
            file = kind.file,
            link = fileLink,
            onLink = onFileLink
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
private const val SPEAKING_ALPHA = 0.14f
private const val WORD_ALPHA = 0.4f

/** The words without their Markdown, a line a block (iOS `MarkdownText.plainText`). */
fun markdownPlainText(text: String): String =
    MarkdownBlock.parse(text).joinToString("\n") { block ->
        when (val kind = block.kind) {
            is Kind.Code -> block.text

            Kind.Rule -> ""

            is Kind.ListItem -> "  ".repeat(kind.depth) + kind.marker + " " +
                markdownInlineText(block.text)

            is Kind.Callout -> kind.kind.label + ": " + markdownInlineText(block.text)

            is Kind.Heading, Kind.Paragraph -> markdownInlineText(block.text)
        }
    }

@Composable
private fun headingStyle(level: Int): TextStyle {
    val type = LpmTheme.typography
    return when (level) {
        1 -> type.title3.copy(fontWeight = FontWeight.Bold)
        2 -> type.headline
        3 -> type.subheadline.copy(fontWeight = FontWeight.SemiBold)
        else -> type.footnote.copy(fontWeight = FontWeight.SemiBold)
    }
}
