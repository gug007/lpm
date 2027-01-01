package cx.lpm.mobile.core.model

/**
 * A mention in a sent prompt, as the desktop's composer chipped it: a block the "@"
 * menu captured (logs, output, changes, a commit, a pull request, an issue) or a file
 * or folder. [sent] is what went to the agent in its place.
 */
data class PromptChip(val kind: Kind, val label: String, val detail: String?, val sent: String) {
    enum class Kind(val hue: Hue) {
        Terminal(Hue.Output),
        Service(Hue.Output),
        Diff(Hue.Git),
        Commit(Hue.Git),
        Pr(Hue.Git),
        Issue(Hue.Git),
        Note(Hue.Sky),
        File(Hue.Sky),
        Folder(Hue.Place)
    }

    /** The composer's chip families: places indigo, git orange, output teal, the rest sky. */
    enum class Hue { Place, Git, Output, Sky }

    val hue: Hue get() = kind.hue

    /** The card's name for it. */
    val noun: String
        get() = when (kind) {
            Kind.Terminal -> "Terminal output"
            Kind.Service -> "Service logs"
            Kind.Diff -> "Changes"
            Kind.Commit -> "Commit"
            Kind.Pr -> "Pull request"
            Kind.Issue -> "Issue"
            Kind.Note -> "Note"
            Kind.File -> "File"
            Kind.Folder -> "Folder"
        }
}

/**
 * A sent prompt read back into what it was made of, as the desktop reads it
 * (promptPieces.ts): the words, a slash command leading them, fenced code, lines quoted
 * from a reply, and the mentions the composer showed as chips.
 */
sealed interface PromptPiece {
    data class Text(val text: String) : PromptPiece
    data class Command(val name: String) : PromptPiece

    /** A file or folder mentioned with "@", in the words. */
    data class Mention(val chip: PromptChip) : PromptPiece
    data class Code(val language: String, val code: String) : PromptPiece
    data class Quote(val text: String) : PromptPiece

    /** A captured block, on its own line. */
    data class Block(val chip: PromptChip) : PromptPiece

    val isBlock: Boolean get() = this is Code || this is Quote || this is Block
}

object PromptPieces {
    fun of(text: String): List<PromptPiece> {
        val lines = text.split("\n")
        val pieces = mutableListOf<PromptPiece>()
        val run = mutableListOf<String>()
        fun flush() {
            if (run.isEmpty()) return
            pieces += words(run)
            run.clear()
        }
        var i = 0
        while (i < lines.size) {
            val captured = block(lines, i)
            if (captured != null) {
                run += captured.prefix
                flush()
                pieces += PromptPiece.Block(captured.chip)
                i = captured.end + 1
                continue
            }
            val code = fenced(lines, i)
            if (code != null) {
                flush()
                pieces += code.first
                i = code.second + 1
                continue
            }
            run += lines[i]
            i++
        }
        flush()
        val first = (pieces.firstOrNull() as? PromptPiece.Text)?.text
        val command = first?.takeIf { text.startsWith(it) }?.let(::leadingCommand)
        if (first != null && command != null) {
            val rest = first.substring(command.length)
            pieces.removeAt(0)
            pieces.addAll(
                0,
                listOf(PromptPiece.Command(command)) +
                    listOfNotNull(rest.takeIf { it.isNotEmpty() }?.let(PromptPiece::Text))
            )
        }
        return tidy(pieces.flatMap(::mentions))
    }

    /** The slash command [text] opens with, such as "/review". */
    fun leadingCommand(text: String): String? {
        val match = COMMAND.matchAt(text, 0) ?: return null
        val end = match.range.last + 1
        return match.value.takeIf { end == text.length || text[end].isWhitespace() }
    }

    /**
     * The start of a prompt too long for the list, with the fence it was cut inside closed,
     * so it's drawn as that block until the rest is read; null when it was cut in the words.
     */
    fun closeCut(text: String): String? {
        val start = text.dropLast(1)
        var open: String? = null
        for (line in start.split("\n")) {
            val mark = open
            open = when {
                mark == null -> CODE_FENCE.matchEntire(line)?.groupValues?.get(1)
                closes(line, mark) -> null
                else -> mark
            }
        }
        return open?.let { "$start\n$it" }
    }

    private class Captured(val prefix: String, val chip: PromptChip, val end: Int)

    /**
     * A "<heading>:" line over a fence the "@" menu wrote, and the line its fence closes
     * on. Words before the heading on its line stay words.
     */
    private fun block(lines: List<String>, i: Int): Captured? {
        if (i + 1 >= lines.size || !lines[i].endsWith(":")) return null
        val fence = BLOCK_FENCE.matchEntire(lines[i + 1])?.groupValues?.get(1) ?: return null
        val close = (i + 2 until lines.size).firstOrNull { lines[it] == fence } ?: return null
        val body = lines.subList(i + 2, close).joinToString("\n")
        val line = lines[i].dropLast(1)
        val (start, chip) = heading(line, body) ?: return null
        val sent = lines.subList(i, close + 1).joinToString("\n").drop(start)
        return Captured(line.take(start), chip.copy(sent = sent), close)
    }

    private fun heading(line: String, body: String): Pair<Int, PromptChip>? {
        fun chip(kind: PromptChip.Kind, label: String, detail: String?) =
            PromptChip(kind, label, detail, sent = "")
        TERMINAL.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Terminal,
                "terminal",
                plural(lineCount(body), "line")
            )
        }
        COMMAND_OUTPUT.find(line)?.let {
            return it.range.first to commandChip(body, exitCode = it.groupValues[1])
        }
        SERVICE.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Service,
                it.groupValues[1],
                "logs · ${plural(lineCount(body), "line")}"
            )
        }
        CHANGES.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Diff,
                "Uncommitted changes",
                plural(it.groupValues[1].toIntOrNull() ?: 0, "file")
            )
        }
        BRANCH_CHANGES.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Diff,
                "Changes on this branch",
                plural(it.groupValues[1].toIntOrNull() ?: 0, "file")
            )
        }
        COMMIT.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Commit,
                it.groupValues[1].take(7),
                commitSubject(body)
            )
        }
        PULL_REQUEST.find(line)?.let {
            val thread = Thread(body)
            val detail =
                if (thread.comments > 0) plural(thread.comments, "comment") else thread.title
            return it.range.first to chip(PromptChip.Kind.Pr, "#${it.groupValues[1]}", detail)
        }
        ISSUE.find(line)?.let {
            return it.range.first to chip(
                PromptChip.Kind.Issue,
                "#${it.groupValues[1]}",
                Thread(body).title
            )
        }
        NOTE.find(line)?.let {
            return it.range.first to chip(PromptChip.Kind.Note, MentionNote.name(body), null)
        }
        return null
    }

    /** Fenced code, closed by a fence of its own kind; an unclosed fence is words. */
    private fun fenced(lines: List<String>, i: Int): Pair<PromptPiece, Int>? {
        val open = CODE_FENCE.matchEntire(lines[i]) ?: return null
        val mark = open.groupValues[1]
        val close = (i + 1 until lines.size).firstOrNull { closes(lines[it], mark) } ?: return null
        val language = open.groupValues[2].trim().split(" ").first()
        return PromptPiece.Code(language, lines.subList(i + 1, close).joinToString("\n")) to close
    }

    private fun closes(line: String, mark: String): Boolean {
        val rest = line.trimStart(' ')
        if (line.length - rest.length > 3) return false
        val run = rest.takeWhile { it == mark.first() }
        return run.length >= mark.length && rest.drop(run.length).all(Char::isWhitespace)
    }

    /** Words between the other pieces: runs of quoted lines come apart from the rest. */
    private fun words(lines: List<String>): List<PromptPiece> {
        val out = mutableListOf<PromptPiece>()
        val run = mutableListOf<String>()
        var quoting = false
        fun flush() {
            if (run.isEmpty()) return
            val joined = run.joinToString("\n")
            out += if (quoting) PromptPiece.Quote(joined) else PromptPiece.Text(joined)
            run.clear()
        }
        for (line in lines) {
            val quoted = QUOTED.containsMatchIn(line)
            if (quoted != quoting) {
                flush()
                quoting = quoted
            }
            run += if (quoted) line.replaceFirst(QUOTE_MARK, "") else line
        }
        flush()
        return out
    }

    /** "@/a/path" standing alone in the words, as a chip. */
    private fun mentions(piece: PromptPiece): List<PromptPiece> {
        val text = (piece as? PromptPiece.Text)?.text ?: return listOf(piece)
        val out = mutableListOf<PromptPiece>()
        var at = 0
        for (m in MENTION.findAll(text)) {
            val start = m.range.first
            if (start > 0 && !text[start - 1].isWhitespace() && text[start - 1] != '(') continue
            val path = m.groupValues[1].trimEnd { it in ".,;:!?)" }
            val end = start + path.length + 1
            if (at < start) out += PromptPiece.Text(text.substring(at, start))
            val trimmed = if (path.endsWith("/")) path.dropLast(1) else path
            val name = lastPathComponent(trimmed)
            val isFile = !path.endsWith("/") && pathExtension(name).isNotEmpty()
            out += PromptPiece.Mention(
                PromptChip(
                    kind = if (isFile) PromptChip.Kind.File else PromptChip.Kind.Folder,
                    label = name.ifEmpty { path },
                    detail = null,
                    sent = text.substring(start, end)
                )
            )
            at = end
        }
        if (at < text.length) out += PromptPiece.Text(text.substring(at))
        return out.ifEmpty { listOf(piece) }
    }

    /** Blank lines beside a block are the block's own margin. */
    private fun tidy(pieces: List<PromptPiece>): List<PromptPiece> =
        pieces.mapIndexedNotNull { i, piece ->
            var text = (piece as? PromptPiece.Text)?.text ?: return@mapIndexedNotNull piece
            if (i > 0 && pieces[i - 1].isBlock) text = text.trimStart('\n')
            if (i < pieces.lastIndex && pieces[i + 1].isBlock) text = text.trimEnd('\n')
            text.takeIf { it.isNotEmpty() }?.let(PromptPiece::Text)
        }

    private fun lineCount(text: String): Int = if (text.isEmpty()) 0 else text.split("\n").size

    private fun plural(n: Int, noun: String): String = if (n == 1) "1 $noun" else "$n ${noun}s"

    /**
     * A command's block opens with the command itself, as a prompt shows it. Ctrl-C ends one
     * with 130.
     */
    private fun commandChip(body: String, exitCode: String): PromptChip {
        val command = body.substringBefore("\n").removePrefix("$ ")
        val outcome = when (exitCode) {
            "0" -> null
            "130" -> "stopped"
            else -> "failed"
        }
        return PromptChip(
            PromptChip.Kind.Terminal,
            if (command.length > COMMAND_LABEL) {
                command.take(COMMAND_LABEL - 1) + "…"
            } else {
                command
            },
            listOfNotNull(outcome, plural(lineCount(body), "line")).joinToString(" · "),
            sent = ""
        )
    }

    /** GitShowCommit's "commit <sha>\nAuthor: …\nDate: …\n\n<message>…", its message's first line. */
    private fun commitSubject(body: String): String {
        val lines = body.split("\n")
        val blank = lines.indices.firstOrNull { it > 0 && lines[it].isEmpty() } ?: return ""
        val message = lines.drop(blank + 1).takeWhile { line ->
            !(line.startsWith("diff --git") || STAT_LINE.containsMatchIn(line))
        }
        return message.joinToString("\n").trim().split("\n").first()
    }

    /** A pull request's or issue's "#N title\nurl\n\nbody\n\nDiscussion:\n- …". */
    private class Thread(body: String) {
        val title: String
        val comments: Int

        init {
            val lines = body.split("\n")
            title = THREAD_TITLE.matchEntire(lines.first())?.groupValues?.get(1).orEmpty()
            val split = lines.indexOfFirst { it == "Discussion:" || it == "Comments:" }
            comments = if (split < 0) 0 else lines.drop(split + 1).count { it.startsWith("- ") }
        }
    }

    /** What follows the name's last dot; a name that starts with its only dot has none. */
    private fun pathExtension(name: String): String {
        val dot = name.lastIndexOf('.')
        return if (dot <= 0) "" else name.substring(dot + 1)
    }

    private const val COMMAND_LABEL = 48
    private val COMMAND = Regex("""/[A-Za-z][\w:.\-]*""")
    private val BLOCK_FENCE = Regex("""(`{3,})[\w-]*""")
    private val CODE_FENCE = Regex(""" {0,3}(`{3,}|~{3,})([^`]*)""")
    private val TERMINAL = Regex("""terminal output$""")
    private val COMMAND_OUTPUT = Regex("""Last terminal command \(exit code (-?\d+)\)$""")
    private val SERVICE = Regex("""(\S+) service logs$""")
    private val CHANGES = Regex("""Uncommitted changes \((\d+) files?\)$""")
    private val BRANCH_CHANGES = Regex("""Changes on this branch since \S+ \((\d+) files?\)$""")
    private val COMMIT = Regex("""Commit ([0-9a-f]{7,40})$""")
    private val PULL_REQUEST = Regex("""Pull request #(\d+)$""")
    private val ISSUE = Regex("""Issue #(\d+)$""")
    private val NOTE = Regex("""Project note$""")
    private val QUOTED = Regex("""^ {0,3}>""")
    private val QUOTE_MARK = Regex("""^ {0,3}> ?""")
    private val MENTION = Regex("""@(/\S+)""")
    private val STAT_LINE = Regex("""^ \S.* \| """)
    private val THREAD_TITLE = Regex("""#\d+ (.*)""")
}
