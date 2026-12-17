package cx.lpm.mobile.core.model

private const val CLOSING_MARKS = "?!.,:;*_~'\""
private val OPENING = mapOf(')' to '(', ']' to '[', '}' to '{')

/**
 * An address as a text has it written out, without the marks that close the sentence or
 * a bracket around it. A bracket it opened itself is its own:
 * wikipedia.org/wiki/Mercury_(planet). The desktop's conversation/linkAddress.ts.
 */
fun linkAddress(written: String): String {
    var address = written
    while (address.isNotEmpty()) {
        val last = address.last()
        val open = OPENING[last]
        val spare = open != null && address.count { it == last } > address.count { it == open }
        if (last !in CLOSING_MARKS && !spare) break
        address = address.dropLast(1)
    }
    return address
}
