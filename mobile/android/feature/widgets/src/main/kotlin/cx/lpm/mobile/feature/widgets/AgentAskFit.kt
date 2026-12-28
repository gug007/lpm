package cx.lpm.mobile.feature.widgets

import android.content.Context
import cx.lpm.mobile.core.designsystem.widget.WidgetText
import cx.lpm.mobile.core.model.AgentAskDetails
import cx.lpm.mobile.core.model.AgentWidgetAsk
import kotlin.math.ceil
import kotlin.math.max

/**
 * How a question fits a tall Agents widget, and how many other agents fit under it. A
 * widget can't try layouts as iOS's does (`ViewThatFits`), so the lines are measured: the
 * other agents' rows go first, then the question's extra lines, then answers the chat also
 * has.
 */
internal data class AgentAskFit(
    val rows: Int,
    val compact: Boolean,
    /** How many of a question's choices show. */
    val options: Int
) {
    companion object {
        const val ROW_DP = 28f
        const val RULE_DP = 0.5f
        const val GAP_DP = 6f
        const val CARD_PADDING_DP = 10f
        const val OPTION_DP = 38f
        const val COMPACT_OPTION_DP = 34f
        const val BUTTON_DP = 36f
        const val MAX_ROWS = 9
        private const val MAX_OPTIONS = 4
        private const val QUESTION_LINE_DP = 19f
        private const val DETAIL_LINE_DP = 16f
        private const val CHAT_LINE_DP = 20f
        private const val CARD_TOP_DP = 4f

        /** How many lines of what it's about show, beside those that always do. */
        fun aboutLines(compact: Boolean, details: AgentAskDetails): Int =
            max(1, (if (compact) 2 else 4) - details.kept.size)

        /** [heightDp] and [widthDp] are what's under the header. */
        fun of(
            context: Context,
            ask: AgentWidgetAsk,
            others: Int,
            heightDp: Float,
            widthDp: Float
        ): AgentAskFit {
            val scale = context.resources.configuration.fontScale
            val text = widthDp - 2 * CARD_PADDING_DP
            val choices = minOf(ask.options.size, MAX_OPTIONS)
            val always = ask.options.any { it.action == AgentWidgetAsk.Action.Always }
            fun card(compact: Boolean, options: Int): Float {
                val question = lines(context, ask.question, 14f, text, 2) * QUESTION_LINE_DP * scale
                val about = AgentAskDetails.of(ask.details.lines())
                val kept = lines(context, about.kept.joinToString("\n"), 12f, text, Int.MAX_VALUE)
                val details = DETAIL_LINE_DP * scale * (
                    kept + lines(
                        context,
                        about.about.joinToString("\n"),
                        12f,
                        text,
                        aboutLines(compact, about)
                    )
                    )
                val answers = when {
                    ask.options.isEmpty() -> 0f

                    ask.isPermission -> BUTTON_DP + if (always) GAP_DP + BUTTON_DP else 0f

                    else -> options * ((if (compact) COMPACT_OPTION_DP else OPTION_DP) + GAP_DP) -
                        GAP_DP
                }
                val error = lines(context, ask.error.orEmpty(), 12f, text, 2) *
                    DETAIL_LINE_DP * scale
                val chat = if (ask.written || ask.options.size != options) {
                    CHAT_LINE_DP * scale
                } else {
                    0f
                }
                val parts = listOf(question, details, answers, error, chat).filter { it > 0 }
                return parts.sum() + GAP_DP * max(0, parts.size - 1) + 2 * CARD_PADDING_DP
            }
            val free = heightDp - ROW_DP - CARD_TOP_DP
            val left = free - card(compact = false, options = choices)
            if (left >= 0) {
                val rows = ((left - GAP_DP) / (ROW_DP + RULE_DP)).toInt()
                return AgentAskFit(rows.coerceIn(0, minOf(others, MAX_ROWS)), false, choices)
            }
            val fitting = (choices downTo 1).firstOrNull { card(compact = true, it) <= free } ?: 1
            return AgentAskFit(rows = 0, compact = true, options = fitting)
        }

        private fun lines(
            context: Context,
            text: String,
            sizeSp: Float,
            widthDp: Float,
            max: Int
        ): Int {
            if (text.isEmpty()) return 0
            val measure = WidgetText(context, sizeSp, medium = true)
            return text.lines()
                .sumOf { ceil(measure.widthDp(it) / widthDp * WRAP_SLACK).toInt().coerceAtLeast(1) }
                .coerceAtMost(max)
        }

        // Lines break at words, so they hold a little less than they could.
        private const val WRAP_SLACK = 1.08f
    }
}

internal val AgentWidgetAsk.isPermission: Boolean
    get() = options.any { it.action == AgentWidgetAsk.Action.Allow }
