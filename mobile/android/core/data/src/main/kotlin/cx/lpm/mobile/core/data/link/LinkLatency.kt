package cx.lpm.mobile.core.data.link

/**
 * How long the Mac takes to answer the link's heartbeat ping, in milliseconds: the
 * middle of the last three, so one stray ping doesn't flip the line.
 */
data class LinkLatency(val samples: List<Int> = emptyList()) {
    fun add(ms: Int): LinkLatency = LinkLatency((samples + ms.coerceAtLeast(0)).takeLast(KEPT))

    val ms: Int? get() = samples.sorted().getOrNull((samples.size - 1) / 2)

    /** Never on the first answer alone, which can carry a waking radio's delay. */
    val isSlow: Boolean get() = samples.size >= 2 && (ms ?: 0) >= SLOW_AT

    companion object {
        /** At or past this, typing in the terminal lags enough to feel. */
        const val SLOW_AT = 300
        private const val KEPT = 3
    }
}
