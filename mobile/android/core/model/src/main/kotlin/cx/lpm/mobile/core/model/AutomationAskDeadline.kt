package cx.lpm.mobile.core.model

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

private const val QUESTION_CLOSES = "closes"

/** What becomes of a question nobody answers. */
private fun ending(ask: AutomationAsk): String {
    val only = ask.questions.singleOrNull()
    val default = only?.defaultAnswer
    return when {
        only != null && default != null -> "goes with ${automationAskDisplay(only, default)}"
        !ask.questions.all { it.defaultAnswer != null || it.optional } -> QUESTION_CLOSES
        ask.questions.any { it.defaultAnswer != null } -> "goes on with the defaults"
        else -> "goes on without an answer"
    }
}

private fun timeLeft(expiresAt: Long, nowSecs: Long): String {
    val left = max(0L, expiresAt - nowSecs)
    val mins = max(1, ceil(left / 60.0).toInt())
    return when {
        mins < 60 -> "${mins}m"
        mins < 1440 -> "${(mins / 60.0).roundToInt()}h"
        else -> "${(mins / 1440.0).roundToInt()}d"
    }
}

/** "If nobody answers in 3h, it goes with No" for a question with a deadline. */
fun automationAskDeadlineNote(ask: AutomationAsk, nowSecs: Long): String {
    val expiresAt = ask.expiresAt ?: return ""
    val ending = ending(ask)
    val what = if (ending == QUESTION_CLOSES) "the question" else "it"
    return "If nobody answers in ${timeLeft(expiresAt, nowSecs)}, $what $ending"
}

/** The same in a row's few words: "Goes with No in 3h", "Closes in 3h". */
fun automationAskDeadlineShort(ask: AutomationAsk, nowSecs: Long): String {
    val expiresAt = ask.expiresAt ?: return ""
    val ending = ending(ask).replaceFirstChar { it.uppercaseChar() }
    return "$ending in ${timeLeft(expiresAt, nowSecs)}"
}
