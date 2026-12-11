package cx.lpm.mobile.core.model

private val mentionLast = Regex("""(^|\s)@\S*$""")

/**
 * OpenCode lists files for an "@" word its prompt ends in, and the list takes the Enter
 * meant to send. A space after the word shuts it.
 */
fun shutFileList(text: String): String = if (mentionLast.containsMatchIn(text)) "$text " else text
