package cx.lpm.mobile.feature.terminal.composer

private const val PREVIEW = 60

/** The first words of a prompt on one line, to name it by. */
internal fun String.promptPreview(): String {
    val line = trim().split(Regex("\\s+")).joinToString(" ")
    return if (line.length > PREVIEW) line.takeCodePoints(PREVIEW - 1) + "…" else line
}
