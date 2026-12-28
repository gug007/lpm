package cx.lpm.mobile.core.designsystem.component

import cx.lpm.mobile.core.model.MarkdownFence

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

        /** A quote that's no alert, its words set off by a bar. */
        data object Quote : Kind

        /** A pipe table, its text the lines it was written in. */
        data class Table(val table: MarkdownTable) : Kind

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
        get() = (kind as? Kind.Code)?.let { isPlainText(it.language) } == true

    companion object {
        /** The markers of a task list's items, `- [x]` and `- [ ]`. */
        const val DONE_MARKER = "☑"
        const val OPEN_MARKER = "☐"

        /** Whether a list item's marker is a ticked task, an open one, or no task's. */
        fun task(marker: String): Boolean? = when (marker) {
            DONE_MARKER -> true
            OPEN_MARKER -> false
            else -> null
        }

        /**
         * One pass over the lines: a fence swallows everything up to its closing fence,
         * a blank line ends a paragraph, and anything unrecognized is paragraph text.
         * Soft line breaks inside a paragraph are kept: these documents use them as
         * real breaks. A quote that opens with one of GitHub's alerts, `> [!WARNING]`,
         * is a callout; given [labels], so is a paragraph that opens with a kind's name
         * and a colon, as an agent writes one. A paragraph's line followed by a delimiter
         * row opens a table, which runs while lines have cells. An indented line under a
         * list item, or an indented paragraph a blank line below it, goes on with the item.
         */
        fun parse(source: String, labels: Boolean = false): List<MarkdownBlock> {
            val blocks = mutableListOf<MarkdownBlock>()
            val paragraph = mutableListOf<String>()
            val quote = mutableListOf<String>()
            var fenced: MutableList<String>? = null
            var fenceOpening = ""
            var fenceMarks = ""
            var fenceIndent = ""
            var itemColumn = 0
            var afterBlank = false
            // What joins the paragraph to the list item it goes on with.
            var joint: String? = null
            var table: MarkdownTable? = null
            val tableLines = mutableListOf<String>()

            fun emit(kind: Kind, text: String) {
                blocks += MarkdownBlock(blocks.size, kind, text)
            }

            fun flushParagraph() {
                val goesOn = joint
                joint = null
                if (paragraph.isEmpty()) return
                val text = paragraph.joinToString("\n")
                paragraph.clear()
                if (goesOn != null) {
                    val item = blocks.removeAt(blocks.lastIndex)
                    val whole = if (item.text.isEmpty()) text else item.text + goesOn + text
                    blocks += item.copy(text = whole)
                    return
                }
                val callout = if (labels) CalloutKind.labeled(text) else null
                if (callout != null) {
                    emit(Kind.Callout(callout.first), callout.second)
                } else {
                    emit(Kind.Paragraph, text)
                }
            }

            fun flushQuote() {
                val first = quote.firstOrNull() ?: return
                flushParagraph()
                val alert = CalloutKind.alert(first)
                if (alert != null) {
                    val (kind, title) = alert
                    val rest = quote.drop(1).dropWhile { it.isEmpty() }
                    val titled = if (title.isEmpty()) emptyList() else listOf("**$title**")
                    emit(Kind.Callout(kind), (titled + rest).joinToString("\n"))
                } else {
                    emit(Kind.Quote, quote.joinToString("\n").trim('\n'))
                }
                quote.clear()
            }

            fun flushTable() {
                val rows = table ?: return
                emit(Kind.Table(rows), tableLines.joinToString("\n"))
                table = null
                tableLines.clear()
            }

            for (line in source.split("\n")) {
                val trimmed = line.trimSpaces()
                val rows = table
                if (rows != null) {
                    val next = rows.adding(trimmed)
                    if (next != null) {
                        table = next
                        tableLines += trimmed
                        continue
                    }
                    flushTable()
                }
                val open = fenced
                if (open == null && trimmed.startsWith(">")) {
                    quote += trimmed.drop(1).trimSpaces()
                    continue
                }
                if (open == null) flushQuote()
                val marks = if (open == null) MarkdownFence.marks(trimmed) else null
                val opened = if (open == null && marks == null && trimmed.isNotEmpty()) {
                    paragraph.lastOrNull()?.let { MarkdownTable.opening(it, trimmed) }
                } else {
                    null
                }
                when {
                    open != null -> if (MarkdownFence.closes(trimmed, fenceMarks)) {
                        emit(code(fenceOpening), open.joinToString("\n"))
                        fenced = null
                    } else {
                        open += line.removePrefix(line.commonPrefixWith(fenceIndent))
                    }

                    marks != null -> {
                        flushParagraph()
                        fenced = mutableListOf()
                        fenceOpening = trimmed
                        fenceMarks = marks
                        fenceIndent = indent(line)
                    }

                    trimmed.isEmpty() -> {
                        flushParagraph()
                        afterBlank = true
                    }

                    opened != null -> {
                        val header = paragraph.removeAt(paragraph.lastIndex)
                        flushParagraph()
                        table = opened
                        tableLines += listOf(header, trimmed)
                    }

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
                                emit(item.kind, item.text)
                                itemColumn = item.column
                                afterBlank = false
                            }

                            else -> {
                                if (paragraph.isEmpty() &&
                                    blocks.lastOrNull()?.kind is Kind.ListItem &&
                                    indent(line).length >= (if (afterBlank) itemColumn else 1)
                                ) {
                                    joint = if (afterBlank) "\n\n" else "\n"
                                }
                                paragraph += trimmed
                            }
                        }
                    }
                }
            }
            fenced?.let { emit(code(fenceOpening), it.joinToString("\n")) }
            flushTable()
            flushQuote()
            flushParagraph()
            return blocks
        }

        private val plainTextLanguages = setOf("", "text", "txt", "plain", "plaintext")
        private val proseLanguages = plainTextLanguages + setOf("markdown", "md")

        internal fun isPlainText(language: String): Boolean =
            language.lowercase() in plainTextLanguages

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

        private fun indent(line: String): String = line.takeWhile { it == ' ' || it == '\t' }

        /** A list item's line, its words starting at [column]. */
        private class Item(val kind: Kind, val column: Int, val text: String)

        private fun listItem(line: String): Item? {
            val indent = indent(line).length
            val body = line.substring(indent)
            val depth = minOf(MAX_DEPTH, indent / 2)
            val first = body.firstOrNull() ?: return null
            if (first == '-' || first == '*' || first == '+') {
                if (body.getOrNull(1) != ' ') return null
                val text = body.substring(1).trimSpaces()
                for ((box, marker) in TASK_BOXES) {
                    if (text == box || text.startsWith("$box ")) {
                        val words = text.drop(box.length).trimSpaces()
                        return Item(Kind.ListItem(marker, depth), indent + 2, words)
                    }
                }
                return Item(Kind.ListItem("•", depth), indent + 2, text)
            }
            val digits = body.takeWhile { it.isDigit() }
            if (digits.isEmpty()) return null
            val after = body.substring(digits.length)
            if (after.getOrNull(0) != '.' || after.getOrNull(1) != ' ') return null
            val column = indent + digits.length + 2
            return Item(Kind.ListItem("$digits.", depth), column, after.substring(1).trimSpaces())
        }

        private fun String.trimSpaces(): String = trim(' ', '\t')

        private val TASK_BOXES =
            listOf("[ ]" to OPEN_MARKER, "[x]" to DONE_MARKER, "[X]" to DONE_MARKER)

        private const val MAX_HEADING = 6
        private const val MAX_DEPTH = 3
    }
}
