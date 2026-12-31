package cx.lpm.mobile.core.model

private const val MIN_FENCE = 3

/**
 * [body] under [heading] in a code fence, for an agent's prompt. The fence is longer than
 * any run of backticks inside, so the text can't end it.
 */
fun fencedBlock(heading: String, body: String): String {
    val longest = Regex("`+").findAll(body).maxOfOrNull { it.value.length } ?: 0
    val fence = "`".repeat(maxOf(MIN_FENCE, longest + 1))
    return "$heading:\n$fence\n$body\n$fence"
}
