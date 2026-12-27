package cx.lpm.mobile.core.ui.diff

/** Past this many lines a run of changes is left as it is: matching them costs too much. */
private const val LONGEST_RUN = 2_000

/**
 * [diff] without the lines that only moved sideways, for "Hide Whitespace": a removed and
 * an added line that differ only in the spaces around them become one unchanged line, and
 * a hunk left with no change goes. Null when it has no such lines. A hunk among the lines
 * [opened] (numbered as in the old file) stays, as they were asked for.
 */
fun hideWhitespace(diff: String, opened: List<IntRange> = emptyList()): String? {
    val raw = fileLines(diff)
    val out = mutableListOf<String>()
    var found = false
    var i = 0
    while (i < raw.size) {
        val header = raw[i++]
        out += header
        if (!header.startsWith("@@")) continue
        val body = mutableListOf<String>()
        while (i < raw.size && !raw[i].startsWith("@@")) {
            if (!raw[i].startsWith("\\") && !isFileHeader(raw, i)) body += raw[i]
            i++
        }
        val quiet = hiding(body)
        when {
            quiet == null -> out += body
            quiet.any(::changes) || shows(header, body, opened) -> out += quiet
            else -> out.removeAt(out.lastIndex)
        }
        found = found || quiet != null
    }
    return if (found) out.joinToString("\n") else null
}

private fun changes(line: String) = line.startsWith("+") || line.startsWith("-")

private fun shows(header: String, body: List<String>, opened: List<IntRange>): Boolean {
    val start = parseHunkHeader(header).oldStart
    val end = start + body.count { !it.startsWith("+") }
    return opened.any { it.first < end && it.last >= start }
}

/** A hunk's lines with its whitespace changes gone; null when it has none. */
private fun hiding(body: List<String>): List<String>? {
    val out = mutableListOf<String>()
    var found = false
    var i = 0
    while (i < body.size) {
        if (!changes(body[i])) {
            out += body[i++]
            continue
        }
        val run = body.drop(i).takeWhile(::changes)
        i += run.size
        val (removed, added) = run.partition { it.startsWith("-") }
        val pairs = pairs(removed, added)
        found = found || pairs.isNotEmpty()
        var r = 0
        var a = 0
        for ((old, new) in pairs) {
            out += removed.subList(r, old) + added.subList(a, new)
            out += " " + added[new].drop(1)
            r = old + 1
            a = new + 1
        }
        out += removed.drop(r) + added.drop(a)
    }
    return if (found) out else null
}

/** The removed and added lines that are the same but for the spaces around them, in order. */
private fun pairs(removed: List<String>, added: List<String>): List<Pair<Int, Int>> {
    if (removed.isEmpty() || added.isEmpty() || removed.size + added.size > LONGEST_RUN) {
        return emptyList()
    }
    val old = removed.map { it.drop(1).trim() }
    val new = added.map { it.drop(1).trim() }
    if (old.none(new.toSet()::contains)) return emptyList()
    // How long the longest run of lines in both is, from each pair of lines on.
    val longest = Array(old.size + 1) { IntArray(new.size + 1) }
    for (o in old.indices.reversed()) {
        for (n in new.indices.reversed()) {
            longest[o][n] = if (old[o] == new[n]) {
                longest[o + 1][n + 1] + 1
            } else {
                maxOf(longest[o + 1][n], longest[o][n + 1])
            }
        }
    }
    val out = mutableListOf<Pair<Int, Int>>()
    var o = 0
    var n = 0
    while (o < old.size && n < new.size) {
        when {
            old[o] == new[n] -> out += o++ to n++
            longest[o + 1][n] >= longest[o][n + 1] -> o++
            else -> n++
        }
    }
    return out
}
