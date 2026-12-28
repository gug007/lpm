package cx.lpm.mobile.feature.terminal.composer

/**
 * Whether [now] is another prompt put over all of [before], rather than an edit of it. The
 * field says only what it holds, so most of a prompt gone for something else counts as
 * another one, and so does one letter in place of it all.
 */
internal fun writtenOver(before: String, now: String): Boolean {
    val head = before.commonPrefixWith(now).length
    val shorter = minOf(before.length, now.length)
    val tail = minOf(before.commonSuffixWith(now).length, shorter - head)
    val kept = head + tail
    if (kept == now.length) return kept <= 1 && before.length > 2
    return kept < before.length && kept * 2 < before.length
}

/**
 * Ties the prompt on screen to the saved draft [draft] (its history id) it was opened from:
 * sending it turns that draft into the sent message, and saving it again updates it.
 */
fun ComposerStore.tie(draft: String?) = update { s ->
    if (s.activeIndex !in s.tabs.indices) return@update s
    s.copy(tabs = s.tabs.replaced(s.activeIndex) { it.copy(draft = draft) })
}

/** The prompt on screen in other words, the draft it was opened from still its own. */
internal fun ComposerStore.reword(words: String) {
    val draft = current.activeTab.draft
    setText(words)
    tie(draft)
}
