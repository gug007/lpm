import Foundation

/// Whether `now` is another prompt put over all of `before`, rather than an edit of it. The
/// field says only what it holds, so most of a prompt gone for something else counts as
/// another one, and so does one letter in place of it all.
func writtenOver(_ before: String, _ now: String) -> Bool {
    let old = Array(before.utf8), new = Array(now.utf8)
    let shorter = min(old.count, new.count)
    var head = 0
    while head < shorter, old[head] == new[head] { head += 1 }
    var tail = 0
    while tail < shorter - head, old[old.count - 1 - tail] == new[new.count - 1 - tail] { tail += 1 }
    let kept = head + tail
    if kept == new.count { return kept <= 1 && old.count > 2 }
    return kept < old.count && kept * 2 < old.count
}

extension ComposerStore {
    /// Words opened from the saved draft `draft` (its history id): sending them turns that
    /// draft into the sent message, and saving them again updates it.
    func open(_ words: String, draft: String?) {
        text = words
        tie(draft)
    }

    /// The prompt on screen in other words, the draft it was opened from still its own.
    func reword(_ words: String) {
        let draft = activeTab.draft
        text = words
        tie(draft)
    }

    private func tie(_ draft: String?) {
        if tabs.indices.contains(activeIndex) { tabs[activeIndex].draft = draft }
    }
}
