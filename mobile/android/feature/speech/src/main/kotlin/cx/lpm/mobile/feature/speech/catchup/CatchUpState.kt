package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.feature.speech.text.SpeechSegment

enum class CatchUpPhase {
    Reading,

    /** Read to the end: the next one starts by itself in a moment. */
    Gap,
    Listening,

    /** The words wait to be sent. */
    Reviewing,
    Sending,
    Finished
}

/** The run as its sheet shows it (iOS `CatchUpStore`'s observable properties). */
data class CatchUpState(
    val open: Boolean = false,
    val phase: CatchUpPhase = CatchUpPhase.Reading,
    val items: List<CatchUpItem> = emptyList(),
    val index: Int = 0,
    /** The Mac takes replies from here. */
    val canReply: Boolean = false,
    val draft: String = "",
    /** Why the last reply didn't go. */
    val failure: String? = null,
    /** Heard to the end or answered. */
    val heard: Set<String> = emptySet()
) {
    val current: CatchUpItem? get() = items.getOrNull(index)
    val upNext: List<CatchUpItem> get() = items.drop(index + 1)

    /** The reply being read, without the words that say whose it is. */
    val sentences: List<SpeechSegment> get() = current?.sentences.orEmpty()
    val hasDraft: Boolean get() = draft.isNotBlank()

    /** Some of the replies are still unread: skipped, or not on the phone to be read. */
    val leftSome: Boolean get() = items.any { it.id !in heard }
    val replying: Boolean
        get() = phase == CatchUpPhase.Listening || phase == CatchUpPhase.Reviewing ||
            phase == CatchUpPhase.Sending

    internal companion object {
        /** The replies met so far, then those still waiting as they are now, then the new ones. */
        fun queue(
            items: List<CatchUpItem>,
            index: Int,
            unread: List<CatchUpItem>
        ): List<CatchUpItem> {
            val now = unread.associateBy { it.id }
            val met = items.take(index + 1)
            val waiting = items.drop(index + 1).mapNotNull { now[it.id] }
            val known = (met + waiting).mapTo(mutableSetOf()) { it.id }
            return met + waiting + unread.filter { it.id !in known }
        }
    }
}
