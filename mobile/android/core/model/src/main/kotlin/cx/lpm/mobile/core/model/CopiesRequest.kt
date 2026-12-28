package cx.lpm.mobile.core.model

/**
 * Copies asked for in the Duplicate sheet, kept until the Mac answers so that what was
 * typed for the ones it couldn't make isn't lost. [runsHere] is the composer's "Run in
 * duplicates", whose own tab has the prompt by now.
 */
data class CopiesRequest(
    val project: Project,
    val options: DuplicateOptions,
    val runsHere: Boolean = false
) {
    /** The same request for its last [count] copies. */
    fun last(count: Int): CopiesRequest = copy(
        options = options.copy(
            count = count,
            labels = options.labels.takeLast(count),
            abouts = options.abouts.takeLast(count),
            prompts = options.prompts.takeLast(count)
        )
    )
}

/**
 * What to do about copies that weren't made: the sheet again as it was when there are
 * none, else a request for the others.
 */
sealed interface CopiesLeft {
    val request: CopiesRequest

    data class Edit(override val request: CopiesRequest) : CopiesLeft

    data class Rest(override val request: CopiesRequest) : CopiesLeft

    companion object {
        /**
         * Null without a count from the Mac: one that doesn't say how many are left could
         * have made a copy that would be made twice.
         */
        fun of(asked: CopiesRequest?, left: Int?): CopiesLeft? {
            if (asked == null || left == null || left !in 1..asked.options.count) return null
            return if (left == asked.options.count && !asked.runsHere) {
                Edit(asked)
            } else {
                Rest(asked.last(left))
            }
        }
    }
}

/** Copies the Mac stopped making, for the alert that says so. [failed] when it made none. */
data class CopiesStopped(val message: String, val failed: Boolean, val left: CopiesLeft)
