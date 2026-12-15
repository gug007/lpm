package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.model.PrLineNote

/**
 * Finding a noted line again after a push changed a pull request's files, so a note
 * stays on the code it's about and never lands on another line (iOS `PrNotePlacing`).
 */
internal object PrNotePlacing {
    private data class Line(val number: Int, val text: String)

    /**
     * [note], written on [old]'s files, on the same code in [new]'s. Null when that code
     * is gone, or is there more than once and nothing tells which it was.
     */
    fun place(note: PrLineNote, old: List<PrFile>, new: List<PrFile>): PrLineNote? {
        val before = old.firstOrNull { it.path == note.path } ?: return null
        val after = new.firstOrNull { it.path == note.path } ?: return null
        if (before.diff == after.diff) return note
        val was = lines(before.diff, note.side)
        val now = lines(after.diff, note.side)
        val at = was.indexOfFirst { it.number == note.line }
        if (at < 0) return null
        val same = now.indices.filter { now[it].text == was[at].text }
        val besideTheSame = same.filter { i ->
            listOf(-1, 1).any { step ->
                val beside = was.getOrNull(at + step)
                beside != null && beside.text == now.getOrNull(i + step)?.text
            }
        }
        val telling = was[at].text.any(Char::isLetterOrDigit)
        val found = besideTheSame.singleOrNull()
            ?: same.takeIf { telling }?.singleOrNull()
            ?: return null
        return note.copy(line = now[found].number)
    }

    /**
     * The lines a note can be on at [side]: the removed ones by their old number, or the
     * rest by their new one.
     */
    private fun lines(diff: String, side: PrLineNote.Side): List<Line> {
        val out = mutableListOf<Line>()
        var old = 0
        var new = 0
        diff.lineSequence().forEach { raw ->
            if (raw.startsWith("@@")) {
                old = start(raw, '-')
                new = start(raw, '+')
                return@forEach
            }
            val text = raw.drop(1)
            when (raw.firstOrNull()) {
                '-' -> {
                    if (side == PrLineNote.Side.LEFT) out += Line(old, text)
                    old += 1
                }

                '+', ' ' -> {
                    if (side == PrLineNote.Side.RIGHT) out += Line(new, text)
                    new += 1
                    if (raw.first() == ' ') old += 1
                }
            }
        }
        return out
    }

    /** 12 or 14 out of `@@ -12,6 +14,8 @@ context`. */
    private fun start(header: String, sign: Char): Int = header.split(' ')
        .firstOrNull { it.startsWith(sign) }
        ?.drop(1)?.substringBefore(',')?.toIntOrNull() ?: 0
}

/** The note as part of a review's summary, once its line is gone. */
internal val PrLineNote.inSummary: String get() = "`$path` line $line: ${body.trim()}"
