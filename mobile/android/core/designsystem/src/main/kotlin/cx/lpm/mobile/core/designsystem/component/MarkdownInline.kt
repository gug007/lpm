package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle

/**
 * Inline markdown — emphasis, strong, strikethrough, code spans, links, addresses written
 * out and backslash escapes — as iOS's inline-only `AttributedString(markdown:)` reads it.
 * Whitespace is kept as written. [code] paints code spans, which carry no font of their
 * own; [link] styles links. [named] makes a code or strong span a link, for the spans
 * whose text it has one for, and has the first say on where a link goes.
 */
fun markdownInline(
    text: String,
    code: SpanStyle,
    link: SpanStyle,
    named: ((String) -> LinkAnnotation?)? = null
): AnnotatedString = buildAnnotatedString { InlineParser(this, code, link, named).parse(text) }

/** The words of inline markdown without its markers. */
fun markdownInlineText(text: String): String = markdownInline(text, PLAIN, PLAIN).text

private val PLAIN = SpanStyle()

private class InlineParser(
    private val out: AnnotatedString.Builder,
    private val code: SpanStyle,
    private val link: SpanStyle,
    private val named: ((String) -> LinkAnnotation?)?
) {
    private var linked = false

    fun parse(s: String) {
        val bare = if (linked) emptyMap() else bareLinks(s)
        var i = 0
        while (i < s.length) {
            val c = s[i]
            val address = bare[i]
            val angled = if (c == '<') bare[i + 1]?.takeIf { s.getOrNull(it.end) == '>' } else null
            i = when {
                address != null -> {
                    linkTo(address.url) { out.append(s, i, address.end) }
                    address.end
                }

                angled != null -> {
                    linkTo(angled.url) { out.append(s, i + 1, angled.end) }
                    angled.end + 1
                }

                c == '\\' && i + 1 < s.length && s[i + 1] in ESCAPABLE -> {
                    out.append(s[i + 1])
                    i + 2
                }

                c == '`' -> codeSpan(s, i)

                s.startsWith("**", i) || s.startsWith("__", i) -> wrapped(s, i, 2, STRONG)

                s.startsWith("~~", i) -> wrapped(s, i, 2, STRIKE)

                c == '*' || (c == '_' && s.getOrNull(i - 1)?.isLetterOrDigit() != true) ->
                    wrapped(s, i, 1, EMPHASIS)

                c == '[' -> linkAt(s, i)

                else -> {
                    out.append(c)
                    i + 1
                }
            }
        }
    }

    private fun codeSpan(s: String, start: Int): Int {
        val ticks = s.substring(start).takeWhile { it == '`' }.length
        val fence = "`".repeat(ticks)
        val close = s.indexOf(fence, start + ticks)
        if (close < 0) {
            out.append(fence)
            return start + ticks
        }
        var inner = s.substring(start + ticks, close)
        if (inner.length > 2 && inner.startsWith(' ') && inner.endsWith(' ')) {
            inner = inner.substring(1, inner.length - 1)
        }
        val target = named?.invoke(inner)
        if (target != null) {
            out.withLink(target) { withStyle(code) { append(inner) } }
        } else {
            out.withStyle(code) { append(inner) }
        }
        return close + ticks
    }

    /** `**strong**`, `*em*`, `~~struck~~`; a delimiter that doesn't close stays as text. */
    private fun wrapped(s: String, start: Int, width: Int, style: SpanStyle): Int {
        val delimiter = s.substring(start, start + width)
        val from = start + width
        val close = s.indexOf(delimiter, from)
        val opens = from < s.length && !s[from].isWhitespace()
        if (close <= from || !opens || s[close - 1].isWhitespace()) {
            out.append(delimiter)
            return from
        }
        val inner = s.substring(from, close)
        val target = if (style == STRONG) named?.invoke(markdownInlineText(inner)) else null
        val styled = {
            val index = out.pushStyle(style)
            parse(inner)
            out.pop(index)
        }
        if (target == null) styled() else link(target, styled)
        return close + width
    }

    private fun linkTo(url: String, words: () -> Unit) =
        link(named?.invoke(url) ?: LinkAnnotation.Url(url, TextLinkStyles(link)), words)

    private fun link(target: LinkAnnotation, words: () -> Unit) {
        val outer = linked
        linked = true
        val index = out.pushLink(target)
        words()
        out.pop(index)
        linked = outer
    }

    /**
     * `[text](url)`, tappable, opening what [named] makes of the url when it makes
     * something of it; anything else starting with `[` is text. Words and url may hold
     * brackets of their own, and a "title" after the url is left out.
     */
    private fun linkAt(s: String, start: Int): Int {
        val textEnd = closing(s, start, '[', ']')
        val urlEnd = if (textEnd >= 0 && s.getOrNull(textEnd + 1) == '(') {
            closing(s, textEnd + 1, '(', ')')
        } else {
            -1
        }
        if (urlEnd < 0) {
            out.append('[')
            return start + 1
        }
        val url = s.substring(textEnd + 2, urlEnd).trim().replace(TITLE, "")
            .replace(ESCAPED_BRACKET, "$1")
        linkTo(url) { parse(s.substring(start + 1, textEnd)) }
        return urlEnd + 1
    }

    /** Where the bracket at [start] closes, past the pairs inside it; -1 when it doesn't. */
    private fun closing(s: String, start: Int, open: Char, close: Char): Int {
        var depth = 0
        var i = start
        while (i < s.length) {
            when (s[i]) {
                '\\' -> i++
                open -> depth++
                close -> if (--depth == 0) return i
            }
            i++
        }
        return -1
    }

    private companion object {
        val TITLE = Regex("""\s+("[^"]*"|'[^']*')$""")
        val ESCAPED_BRACKET = Regex("""\\([()\[\]])""")
        const val ESCAPABLE = "\\`*_{}[]()#+-.!~|<>"
        val STRONG = SpanStyle(fontWeight = FontWeight.Bold)
        val EMPHASIS = SpanStyle(fontStyle = FontStyle.Italic)
        val STRIKE = SpanStyle(textDecoration = TextDecoration.LineThrough)
    }
}
