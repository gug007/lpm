package cx.lpm.mobile.feature.terminal.composer

/**
 * A prompt closed a moment ago, kept whole while its toast offers Undo: its uploads go on,
 * and land in it.
 */
data class ClosedPrompt(val tab: ComposerTab, val index: Int) {
    val preview: String get() = tab.text.promptPreview().ifEmpty { tab.preview }
}

/** Closes a prompt from its ×, offering it back when there was something in it. */
fun ComposerStore.closePrompt(index: Int) {
    val tab = current.tabs.getOrNull(index)?.takeIf { current.tabs.size > 1 } ?: return
    val kept = ClosedPrompt(tab, index).takeIf {
        tab.text.isNotBlank() || tab.attachments.isNotEmpty()
    }
    update { it.copy(closed = kept) }
    closeTab(index)
}

/** Undo: the prompt goes back in its place with all it held. */
fun ComposerStore.reopenPrompt() = update { s ->
    val back = s.closed ?: return@update s
    val index = back.index.coerceAtMost(s.tabs.size)
    s.copy(
        tabs = s.tabs.take(index) + back.tab + s.tabs.drop(index),
        activeIndex = index,
        closed = null
    )
}

/** Its toast is gone: what only it held is let go. */
fun ComposerStore.forgetClosed() {
    update { it.copy(closed = null) }
    pruneFileSources()
}
