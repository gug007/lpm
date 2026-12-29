package cx.lpm.mobile.core.data.usage

import cx.lpm.mobile.core.model.AgentStats

/**
 * Which longer period has usage when the one on the Stats screen has none, found by asking
 * the Mac for one period after another (iOS `EarlierUsage`, the desktop's `periodWithUsage`).
 * After each step [asked] is the period to ask for next, if any.
 */
data class EarlierUsage(
    val answer: Answer = Answer.Unknown,
    val asked: Int? = null,
    private val days: Int? = null,
    private val machine: String? = null
) {
    sealed interface Answer {
        /** Not known yet, or the Mac couldn't say. */
        data object Unknown : Answer

        /** The whole history is empty. */
        data object Never : Answer

        /** The shortest longer period with usage; 0 = all time. */
        data class Period(val days: Int) : Answer
    }

    /**
     * The screen's own numbers arrived. An empty period asks again each time, the last
     * answer standing until the next.
     */
    fun shown(stats: AgentStats): EarlierUsage {
        if (stats.totals.totalTokens != 0L) return EarlierUsage()
        val same = stats.days == days && stats.machine == machine
        return EarlierUsage(
            answer = if (same) answer else Answer.Unknown,
            days = stats.days,
            machine = stats.machine
        ).ask(after = stats.days)
    }

    /** Whether these numbers of another period are the ones it waits for. */
    fun awaits(stats: AgentStats): Boolean = stats.days == asked && stats.machine == machine

    /** The awaited period's numbers arrived. */
    fun received(stats: AgentStats): EarlierUsage = if (stats.totals.totalTokens > 0) {
        copy(answer = Answer.Period(stats.days), asked = null)
    } else {
        ask(after = stats.days)
    }

    /** The Mac couldn't answer, or nobody is looking any more. */
    fun stopped(): EarlierUsage = copy(asked = null)

    private fun ask(after: Int): EarlierUsage {
        val next = Periods.dropWhile { it != after }.drop(1).firstOrNull()
        return copy(asked = next, answer = if (next == null) Answer.Never else answer)
    }

    companion object {
        /** What the Stats screen offers, the shortest first; 0 = all time. */
        val Periods = listOf(1, 7, 30, 0)
    }
}
