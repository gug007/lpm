package cx.lpm.mobile.core.model

import kotlin.math.roundToInt

/**
 * A video on its way, of an answer or one an agent makes: which of [AnswerVideo.STEPS] it's
 * on and what it's doing. The desktop's videoProgress.ts.
 */
interface VideoInProgress {
    val step: Int
    val now: AnswerVideo.Now?

    /** A picture of it so far, on the Mac. */
    val still: String?
    val error: String?

    /** How far the step it's on is, from 0 to 1. */
    val stepShare: Float get() = now?.percent?.let { (it / 100).toFloat().coerceIn(0f, 1f) } ?: 0.5f

    /** How far along it is, from 0 to 1. */
    val progress: Float get() = (step + stepShare) / AnswerVideo.STEPS.size

    val stepLabel: String get() = AnswerVideo.STEPS[step]

    val doingLabel: String get() = now?.label ?: stepLabel

    /** How far its step is, "62%", while that says something. */
    val percentLabel: String?
        get() = now?.percent?.takeIf { it < 100 }?.let { "${it.roundToInt()}%" }

    /** How long until it's ready or, while nobody knows, since it was asked for. */
    fun clock(since: Long, at: Long): String {
        now?.endsAt?.let { ends ->
            val left = (ends - at) / 1000.0
            return when {
                left <= 0 -> "almost done"
                left < 60 -> "under 1 min left"
                else -> "${(left / 60).roundToInt()} min left"
            }
        }
        val minutes = (at - since) / 60_000
        return if (minutes < 1) "just started" else "$minutes min so far"
    }

    val failedLabel: String
        get() = error ?: "It stopped while ${stepLabel.replaceFirstChar { it.lowercase() }}"
}
