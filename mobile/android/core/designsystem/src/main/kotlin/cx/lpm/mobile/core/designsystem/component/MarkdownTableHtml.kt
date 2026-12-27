package cx.lpm.mobile.core.designsystem.component

private val space = Regex("\\s+")

/** What the table shows, as the cells alone, for a spreadsheet (the desktop's tableCopy.ts). */
internal fun MarkdownTable.html(): String {
    val lines = listOf(row(header, "th")) + rows.map { row(it, "td") }
    return "<table>${lines.joinToString("")}</table>"
}

private fun row(cells: List<String>, tag: String): String =
    "<tr>${cells.joinToString("") { "<$tag>${words(it)}</$tag>" }}</tr>"

/** A line break in a cell would start another row in a spreadsheet. */
private fun words(cell: String): String = markdownInlineText(cell)
    .replace(space, " ")
    .trim()
    .replace("&", "&amp;")
    .replace("<", "&lt;")
    .replace(">", "&gt;")
