package cx.lpm.mobile.core.designsystem.component

/**
 * One block of the markdown subset lpm documents use. Shared by [MarkdownText] and by
 * the read-aloud text, so a block has one identity whether it's drawn or spoken.
 */
data class MarkdownBlock(val id: Int, val kind: Kind, val text: String) {
    sealed interface Kind {
        data class Heading(val level: Int) : Kind

        data object Paragraph : Kind

        data class ListItem(val marker: String, val depth: Int) : Kind

        /** A note, tip or warning the words call out, its text the words after its kind. */
        data class Callout(val kind: CalloutKind) : Kind

        /**
         * A fence, with the [language] and [file] it names; [wraps] when it has no
         * language, or a prose one.
         */
        data class Code(val wraps: Boolean, val language: String = "", val file: CodeFile? = null) :
            Kind

        data object Rule : Kind
    }

    val isCode: Boolean get() = kind is Kind.Code

    /** A fence of plain words, with no language or a text one, which reading aloud reads. */
    val isPlainText: Boolean
        get() = (kind as? Kind.Code)?.language?.lowercase() in plainTextLanguages

    companion object {
        /**
         * One pass over the lines: a fence swallows everything up to its closing fence,
         * a blank line ends a paragraph, and anything unrecognized is paragraph text.
         * Soft line breaks inside a paragraph are kept: these documents use them as
         * real breaks. A quote that opens with one of GitHub's alerts, `> [!WARNING]`,
         * is a callout; given [labels], so is a paragraph that opens with a kind's name
         * and a colon, as an agent writes one.
         */
        fun parse(source: String, labels: Boolean = false): List<MarkdownBlock> {
            val blocks = mutableListOf<MarkdownBlock>()
            val paragraph = mutableListOf<String>()
            val quote = mutableListOf<String>()
            var fenced: MutableList<String>? = null
            var fenceOpening = ""

            fun emit(kind: Kind, text: String) {
                blocks += MarkdownBlock(blocks.size, kind, text)
            }

            fun flushParagraph() {
                if (paragraph.isEmpty()) return
                val text = paragraph.joinToString("\n")
                val callout = if (labels) CalloutKind.labeled(text) else null
                if (callout != null) {
                    emit(Kind.Callout(callout.first), callout.second)
                } else {
                    emit(Kind.Paragraph, text)
                }
                paragraph.clear()
            }

            fun flushQuote() {
                val first = quote.firstOrNull() ?: return
                val alert = CalloutKind.alert(first)
                if (alert != null) {
                    flushParagraph()
                    val (kind, title) = alert
                    val rest = quote.drop(1).dropWhile { it.isEmpty() }
                    val titled = if (title.isEmpty()) emptyList() else listOf("**$title**")
                    emit(Kind.Callout(kind), (titled + rest).joinToString("\n"))
                } else {
                    paragraph += quote.map { "> $it" }
                }
                quote.clear()
            }

            for (line in source.split("\n")) {
                val trimmed = line.trimSpaces()
                val open = fenced
                if (open == null && trimmed.startsWith(">")) {
                    quote += trimmed.drop(1).trimSpaces()
                    continue
                }
                if (open == null) flushQuote()
                when {
                    trimmed.startsWith("```") || trimmed.startsWith("~~~") -> if (open != null) {
                        emit(code(fenceOpening), open.joinToString("\n"))
                        fenced = null
                    } else {
                        flushParagraph()
                        fenced = mutableListOf()
                        fenceOpening = trimmed
                    }

                    open != null -> open += line

                    trimmed.isEmpty() -> flushParagraph()

                    isRule(trimmed) -> {
                        flushParagraph()
                        emit(Kind.Rule, "")
                    }

                    else -> {
                        val heading = heading(trimmed)
                        val item = if (heading == null) listItem(line) else null
                        when {
                            heading != null -> {
                                flushParagraph()
                                emit(Kind.Heading(heading.first), heading.second)
                            }

                            item != null -> {
                                flushParagraph()
                                emit(item.first, item.second)
                            }

                            else -> paragraph += trimmed
                        }
                    }
                }
            }
            fenced?.let { emit(code(fenceOpening), it.joinToString("\n")) }
            flushQuote()
            flushParagraph()
            return blocks
        }

        private val plainTextLanguages = setOf("", "text", "txt", "plain", "plaintext")
        private val proseLanguages = plainTextLanguages + setOf("markdown", "md")

        /** A fence holds words rather than code when the language it opens with is a prose one. */
        private fun code(opening: String): Kind.Code {
            val info = MarkdownCodeInfo.of(opening)
            return Kind.Code(
                wraps = info.language.lowercase() in proseLanguages,
                language = info.language,
                file = info.file
            )
        }

        private fun isRule(trimmed: String): Boolean {
            if (trimmed.length < 3) return false
            val first = trimmed.first()
            return (first == '-' || first == '*' || first == '_') && trimmed.all { it == first }
        }

        private fun heading(trimmed: String): Pair<Int, String>? {
            val level = trimmed.takeWhile { it == '#' }.length.coerceAtMost(MAX_HEADING)
            if (level == 0) return null
            val rest = trimmed.substring(level)
            if (rest.isNotEmpty() && rest.first() != ' ') return null
            return level to rest.trimSpaces()
        }

        private fun listItem(line: String): Pair<Kind, String>? {
            val indent = line.takeWhile { it == ' ' || it == '\t' }.length
            val body = line.substring(indent)
            val depth = minOf(MAX_DEPTH, indent / 2)
            val first = body.firstOrNull() ?: return null
            if (first == '-' || first == '*' || first == '+') {
                if (body.getOrNull(1) != ' ') return null
                return Kind.ListItem("•", depth) to body.substring(1).trimSpaces()
            }
            val digits = body.takeWhile { it.isDigit() }
            if (digits.isEmpty()) return null
            val after = body.substring(digits.length)
            if (after.getOrNull(0) != '.' || after.getOrNull(1) != ' ') return null
            return Kind.ListItem("$digits.", depth) to after.substring(1).trimSpaces()
        }

        private fun String.trimSpaces(): String = trim(' ', '\t')

        private const val MAX_HEADING = 6
        private const val MAX_DEPTH = 3
    }
}
