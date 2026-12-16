package cx.lpm.mobile.core.ui.diff

/** The block cut after each of the lines [after], so something can be drawn under them. */
fun DiffBlock.split(after: Set<Int>): List<DiffBlock> {
    if (kind != DiffBlockKind.Code || lines.none { it.id in after }) return listOf(this)
    val gutters = gutter.split("\n")
    val ends = code.indices.filter { code[it] == '\n' } + code.length
    if (gutters.size != lines.size || ends.size != lines.size) return listOf(this)
    val out = mutableListOf<DiffBlock>()
    var start = 0
    for (end in lines.indices) {
        if (lines[end].id !in after && end != lines.lastIndex) continue
        val from = if (start == 0) 0 else ends[start - 1] + 1
        val to = ends[end]
        out += copy(
            id = lines[start].id,
            gutter = gutters.subList(start, end + 1).joinToString("\n"),
            code = code.substring(from, to),
            tokens = tokens.filter { it.start >= from && it.end <= to }
                .map { it.copy(start = it.start - from, end = it.end - from) },
            emphasis = emphasis.filter { it.start >= from && it.end <= to }
                .map { it.copy(start = it.start - from, end = it.end - from) },
            rows = rows.subList(start, end + 1),
            lines = lines.subList(start, end + 1)
        )
        start = end + 1
    }
    return out
}
