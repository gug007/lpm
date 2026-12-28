package cx.lpm.mobile.feature.terminal.composer

/** A message on its way out, by its tab: whatever that tab holds beyond it was never sent. */
internal data class SentDraft(val tab: String, val text: String, val attachments: Set<String>) {
    constructor(tab: ComposerTab) : this(
        tab.id,
        tab.text,
        tab.attachments.mapTo(mutableSetOf()) { it.id }
    )

    companion object {
        /**
         * [tab]'s message with only the files that reached the Mac: one whose upload failed
         * wasn't sent, so it stays.
         */
        fun uploaded(tab: ComposerTab) = SentDraft(
            tab.id,
            tab.text,
            tab.attachments.filter { it.macPath != null }.mapTo(mutableSetOf()) { it.id }
        )
    }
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

/**
 * [prompt] takes the place of the `/name args` it was worked out from, [run], for [send] to
 * send. What was typed after that meanwhile stays in the message box.
 */
internal fun ComposerStore.workedOut(run: SentDraft, prompt: String, send: () -> Unit) {
    val index = current.tabs.indexOfFirst { it.id == run.tab }
    if (index < 0) return
    switchTab(index)
    val since = unsentRemainder(run.text, current.text)
    reword(prompt)
    send()
    if (since.isEmpty()) return
    if (current.activeTab.id == run.tab) {
        reword("$prompt $since")
    } else {
        takeBack(since)
    }
}
