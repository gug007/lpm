package cx.lpm.mobile.feature.terminal.history

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle

/**
 * What a History row shows of a prompt while searching: how it begins, or what surrounds
 * the words searched for when those come further down than the row reaches.
 */
internal data class HistoryExcerpt(val pieces: List<Piece>) {
    data class Piece(val text: String, val match: Boolean)

    fun marked(yellow: Color): AnnotatedString = buildAnnotatedString {
        for (piece in pieces) {
            if (piece.match) {
                withStyle(SpanStyle(background = yellow.copy(alpha = MARK_ALPHA))) {
                    append(piece.text)
                }
            } else {
                append(piece.text)
            }
        }
    }

    companion object {
        /** More than a row's three lines ever hold. */
        private const val DRAWN = 600

        /** About the letters a line of the row holds on a phone, and its lines. */
        private const val LINE = 36
        private const val LINES = 3

        /** How much is shown ahead of a match further down. */
        private const val LEAD = 30
        private const val MARK_ALPHA = 0.4f
        private val Space = Regex("\\s+")

        fun of(text: String, search: String): HistoryExcerpt {
            val phrase = search.trim()
            val first = find(phrase, text, 0)
                ?: return HistoryExcerpt(listOf(Piece(text.take(DRAWN), match = false)))
            val near = !shows(text, first.last + 1)
            val start = if (near) startNear(text, first.first) else 0
            val end = minOf(text.length, start + DRAWN)
            val pieces = mutableListOf<Piece>()
            if (start > 0) pieces += Piece("… ", match = false)
            fun add(from: Int, to: Int, match: Boolean) {
                if (from >= to) return
                val part = text.substring(from, to)
                pieces += Piece(if (near) part.replace(Space, " ") else part, match)
            }
            var at = start
            var next: IntRange? = first
            while (next != null && next.first < end) {
                add(at, next.first, match = false)
                add(next.first, next.last + 1, match = true)
                at = next.last + 1
                next = find(phrase, text, at)
            }
            add(at, end, match = false)
            return HistoryExcerpt(pieces)
        }

        /**
         * Found as the Mac's search finds it: the words as one phrase, telling capitals apart
         * only outside A–Z.
         */
        private fun find(phrase: String, text: String, from: Int): IntRange? {
            if (phrase.isEmpty()) return null
            return (from..text.length - phrase.length).firstOrNull { at ->
                phrase.indices.all { folded(text[at + it]) == folded(phrase[it]) }
            }?.let { it until it + phrase.length }
        }

        private fun folded(letter: Char): Char = if (letter in 'A'..'Z') letter + 32 else letter

        /** Whether the row, showing the prompt from its start, reaches [end]. */
        private fun shows(text: String, end: Int): Boolean {
            var taken = 1
            var column = 0
            for (at in 0 until end) {
                if (text[at] == '\n') {
                    taken += 1
                    column = 0
                } else {
                    column += 1
                    if (column > LINE) {
                        taken += 1
                        column = 1
                    }
                }
                if (taken > LINES) return false
            }
            return true
        }

        /** From a word's start, [LEAD] letters or less ahead of the match. */
        private fun startNear(text: String, match: Int): Int {
            val from = match - LEAD
            if (from <= 0) return 0
            val gap = (from until match).firstOrNull { text[it].isWhitespace() }
                ?: return if (text[from].isLowSurrogate()) from + 1 else from
            return (gap until match).firstOrNull { !text[it].isWhitespace() } ?: match
        }
    }
}
