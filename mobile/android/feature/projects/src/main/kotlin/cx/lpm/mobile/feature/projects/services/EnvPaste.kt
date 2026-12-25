package cx.lpm.mobile.feature.projects.services

import cx.lpm.mobile.core.model.pastedText

private val ASSIGNMENT = Regex(
    """^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_.-]*)[ \t]*=""" +
        """(?:[ \t]*"((?:\\[\s\S]|[^"\\])*)"|[ \t]*'([^']*)'|([^\r\n]*))""",
    RegexOption.MULTILINE
)
private val ESCAPE = Regex("""\\([\s\S])""")
private val COMMENT = Regex("""\s#.*$""")

/**
 * The variables in text copied from a .env file, in its order; a name written twice keeps
 * its last value, as it does when the file is loaded. Mirrors the desktop's `envPaste`.
 */
internal fun parseEnvLines(text: String): List<EnvRow> {
    val found = LinkedHashMap<String, String>()
    ASSIGNMENT.findAll(text).forEach { match ->
        val (name, double, single, bare) = List(GROUPS) { match.groups[it + 1]?.value }
        found[name.orEmpty()] =
            double?.let(::unescaped) ?: single ?: uncommented(bare.orEmpty())
    }
    return found.map { (key, value) -> EnvRow(key, value) }
}

/**
 * The rows after [id]'s KEY was edited to [new]: lines pasted into it become rows, and a
 * Return leaves the name on its one line.
 */
internal fun List<EnvRow>.withEditedKey(id: String, new: String): List<EnvRow> {
    val row = firstOrNull { it.id == id } ?: return this
    val pasted = pastedText(row.key, new)
    if (pasted != null) {
        val inserted = parseEnvLines(pasted)
        if (inserted.isNotEmpty()) return withPasted(inserted, id)
        // Pasted over the name that was there.
        val whole = parseEnvLines(new)
        if (whole.isNotEmpty()) {
            return map { if (it.id == id) it.copy(key = "", value = "") else it }
                .withPasted(whole, id)
        }
    }
    val name = new.filterNot { it == '\n' || it == '\r' }
    return map { if (it.id == id) it.copy(key = name) else it }
}

/**
 * The rows with the pasted ones in: a name already there takes its new value, and the rest
 * land at [id], in its place while it's still blank.
 */
private fun List<EnvRow>.withPasted(pasted: List<EnvRow>, id: String): List<EnvRow> {
    val left = pasted.associateByTo(LinkedHashMap()) { it.key }
    val updated = map { row -> left.remove(row.key)?.let { row.copy(value = it.value) } ?: row }
    val at = indexOfFirst { it.id == id }
    val blank = updated[at].key.isEmpty() && updated[at].value.isEmpty()
    return updated.take(if (blank) at else at + 1) + left.values + updated.drop(at + 1)
}

private fun unescaped(value: String): String = ESCAPE.replace(value) { match ->
    when (val c = match.groupValues[1]) {
        "n" -> "\n"
        "r" -> "\r"
        "t" -> "\t"
        "\"", "\\", "$" -> c
        else -> match.value
    }
}

/** A # starts a comment only after a space: #fff and a URL's #part are values. */
private fun uncommented(value: String): String = COMMENT.replace(value, "").trim(' ', '\t')

private const val GROUPS = 4
