package cx.lpm.mobile.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.theme.LpmColors

private val CODES = Regex(
    "\u001B\\[([0-9;:]*)m|\u001B\\[[0-9;:?<=>]*[ -/]*[@-~]|" +
        "\u001B\\][^\u0007\u001B]*(?:\u0007|\u001B\\\\)?|\u001B[@-_]|\r"
)

/**
 * Output with the colors a program printed, in place of the raw codes, and every other
 * control code left out. Each line starts plain, as in the desktop's output (iOS `AnsiText`).
 */
fun ansiText(text: String, colors: LpmColors): AnnotatedString {
    if ('\u001B' !in text && '\r' !in text) return AnnotatedString(text)
    return buildAnnotatedString {
        text.replace("\r\n", "\n").split('\n').forEachIndexed { index, line ->
            if (index > 0) append('\n')
            var style = AnsiStyle()
            var at = 0
            for (match in CODES.findAll(line)) {
                append(line.substring(at, match.range.first), style, colors)
                at = match.range.last + 1
                match.groups[1]?.let { style = style.read(it.value, colors) }
            }
            append(line.substring(at), style, colors)
        }
    }
}

private fun AnnotatedString.Builder.append(text: String, style: AnsiStyle, colors: LpmColors) {
    if (style == AnsiStyle()) append(text) else withStyle(style.span(colors)) { append(text) }
}

private data class AnsiStyle(
    val color: Color? = null,
    val bold: Boolean = false,
    val dim: Boolean = false
) {
    fun span(colors: LpmColors): SpanStyle = SpanStyle(
        color = when {
            color != null -> if (dim) color.copy(alpha = DIMMED) else color
            dim -> colors.secondaryLabel
            else -> Color.Unspecified
        },
        fontWeight = if (bold) FontWeight.Bold else null
    )

    fun read(codes: String, colors: LpmColors): AnsiStyle {
        val numbers = codes.split(';', ':').mapNotNull { it.toIntOrNull() }
        if (numbers.isEmpty()) return AnsiStyle()
        var out = this
        var i = 0
        while (i < numbers.size) {
            when (val n = numbers[i]) {
                0 -> out = AnsiStyle()

                1 -> out = out.copy(bold = true)

                2 -> out = out.copy(dim = true)

                22 -> out = out.copy(bold = false, dim = false)

                39 -> out = out.copy(color = null)

                in 30..37 -> out = out.copy(color = named(n - 30, colors))

                in 90..97 -> out = out.copy(color = named(n - 90, colors))

                38, 48 -> {
                    val rest = numbers.drop(i + 1)
                    if (n == 38) out = out.copy(color = extended(rest, colors) ?: out.color)
                    i += if (rest.firstOrNull() == 2) 4 else 2
                }
            }
            i++
        }
        return out
    }
}

private const val DIMMED = 0.6f

private fun named(index: Int, colors: LpmColors): Color = when (index) {
    0 -> colors.secondaryLabel
    1 -> colors.red
    2 -> colors.green
    3 -> colors.yellow
    4 -> colors.blue
    5 -> colors.purple
    6 -> colors.teal
    else -> colors.label
}

private fun extended(rest: List<Int>, colors: LpmColors): Color? {
    if (rest.size >= 4 && rest[0] == 2) return Color(rest[1], rest[2], rest[3])
    if (rest.size < 2 || rest[0] != 5) return null
    val n = rest[1]
    return when {
        n < 16 -> named(n % 8, colors)

        n < 232 -> {
            fun level(v: Int) = if (v == 0) 0 else v * 40 + 55
            val c = n - 16
            Color(level(c / 36), level(c / 6 % 6), level(c % 6))
        }

        else -> ((n - 232) * 10 + 8).let { Color(it, it, it) }
    }
}
