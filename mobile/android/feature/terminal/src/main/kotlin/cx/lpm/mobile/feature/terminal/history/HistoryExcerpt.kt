package cx.lpm.mobile.feature.terminal.history

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.model.HistorySearch

/**
 * What a History row shows of a prompt while searching: how it begins, or what surrounds
 * each of the words searched for when one comes further down than the row reaches.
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

        /** How much is shown ahead of a match further down, at most. */
        private const val LEAD = 30

        /** What the mark between two parts takes: less than that left out is shown. */
        private const val GAP = 3
        private const val MARK_ALPHA = 0.4f
        private val Space = Regex("\\s+")

        fun of(text: String, search: String): HistoryExcerpt {
            val terms = HistorySearch.terms(search)
            val places = terms.mapNotNull { HistorySearch.find(it, text, 0) }.sortedBy { it.first }
            val near = places.any { !shows(text, it.last + 1) }
            val parts =
                if (near) partsAround(text, places) else listOf(0 until minOf(text.length, DRAWN))
            val pieces = mutableListOf<Piece>()
            var shownTo = 0
            for (part in parts) {
                if (part.first > shownTo) {
                    pieces += Piece(if (pieces.isEmpty()) "… " else " … ", match = false)
                }
                shownTo = part.last + 1
                fun add(from: Int, to: Int, match: Boolean) {
                    if (from >= to) return
                    val words = text.substring(from, to)
                    pieces += Piece(if (near) words.replace(Space, " ") else words, match)
                }
                var at = part.first
                for (found in marks(terms, text, part)) {
                    add(at, found.first, match = false)
                    add(found.first, found.last + 1, match = true)
                    at = found.last + 1
                }
                add(at, part.last + 1, match = false)
            }
            return HistoryExcerpt(pieces)
        }

        /** Every place one of the words starts in [part], in order, those that meet as one. */
        private fun marks(terms: List<String>, text: String, part: IntRange): List<IntRange> {
            val found = terms.flatMap { term ->
                generateSequence(HistorySearch.find(term, text, part.first)) {
                    HistorySearch.find(term, text, it.last + 1)
                }.takeWhile { it.first <= part.last }.toList()
            }
            val joined = mutableListOf<IntRange>()
            for (place in found.sortedBy { it.first }) {
                val last = joined.lastOrNull()
                if (last != null && place.first <= last.last + 1) {
                    joined[joined.lastIndex] = last.first..maxOf(last.last, place.last)
                } else {
                    joined += place
                }
            }
            return joined
        }

        /**
         * What surrounds each word, sharing the row's lines between them. The last part runs
         * on, for the row to cut where its lines end.
         */
        private fun partsAround(text: String, places: List<IntRange>): List<IntRange> {
            val share = LINE * LINES / places.size
            val lead = minOf(LEAD, share * 2 / 5)
            val parts = mutableListOf<IntRange>()
            for (place in places) {
                val from = startNear(text, place.first, lead)
                val tail = maxOf(0, share - lead - (place.last + 1 - place.first))
                val to = endNear(text, place.last + 1, tail)
                val last = parts.lastOrNull()
                if (last != null && from <= last.last + 1 + GAP) {
                    parts[parts.lastIndex] = last.first until maxOf(last.last + 1, to)
                } else {
                    parts += from until to
                }
            }
            val last = parts.removeAt(parts.lastIndex).first
            return parts + listOf(last until minOf(text.length, last + DRAWN))
        }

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

        /** From a word's start, [lead] letters or less ahead of the match. */
        private fun startNear(text: String, match: Int, lead: Int): Int {
            val from = match - lead
            if (from <= 0) return 0
            val gap = (from until match).firstOrNull { text[it].isWhitespace() }
                ?: return if (text[from].isLowSurrogate()) from + 1 else from
            return (gap until match).firstOrNull { !text[it].isWhitespace() } ?: match
        }

        /** To a word's end, [tail] letters or less past the match. */
        private fun endNear(text: String, match: Int, tail: Int): Int {
            val to = match + tail
            if (to >= text.length) return text.length
            return (to downTo match).firstOrNull { text[it].isWhitespace() } ?: match
        }
    }
}
