package cx.lpm.mobile.core.model

/**
 * A plan's limit an agent's turn stopped at, which its row shows in place of a
 * problem. Mirrors the desktop's agentLimit.ts.
 */
data class AgentLimit(
    /** Whose limit it is and which: "Main login hit its weekly limit". */
    val headline: String,
    /** Unix seconds; 0 when nothing says when it resets. */
    val resetsAt: Long
) {
    /** [now] is unix millis. */
    fun isOver(now: Double): Boolean = resetsAt > 0 && resetsAt * 1000.0 <= now

    /** "Limit · 2h 40m": how long until it resets, then that the agent can go on. */
    fun words(now: Double): String {
        if (isOver(now)) return "Can go on"
        val left = resetShort(resetsAt, now)
        return if (left.isEmpty()) LABEL else "$LABEL · $left"
    }

    companion object {
        const val LABEL = "Limit"

        /** Null for an account put on hold, which isn't a limit. */
        fun of(stop: LimitStop?): AgentLimit? =
            stop?.takeIf { it.kind != "hold" }?.let { AgentLimit(it.headline, it.resetsAt) }
    }
}
