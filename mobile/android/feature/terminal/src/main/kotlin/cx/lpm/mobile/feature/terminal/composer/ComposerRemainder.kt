package cx.lpm.mobile.feature.terminal.composer

/** A message on its way out, by its tab: whatever that tab holds beyond it was never sent. */
internal data class SentDraft(val tab: String, val text: String, val attachments: Set<String>) {
    constructor(tab: ComposerTab) : this(
        tab.id,
        tab.text,
        tab.attachments.mapTo(mutableSetOf()) { it.id }
    )
}

/**
 * What a message box keeps once its message has gone: nothing when it still holds just what
 * was sent, else what was written meanwhile. A message changed anywhere but at its end stays
 * whole, since what's new in it can't be told apart (the desktop's composerRemainder.ts).
 */
internal fun unsentRemainder(sent: String, now: String): String {
    val gone = sent.trimEnd()
    if (now.trimEnd() == gone) return ""
    return if (now.startsWith(gone)) now.drop(gone.length).trimStart() else now
}
