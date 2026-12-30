import Foundation

/// A prompt closed a moment ago, kept whole while its toast offers Undo: its uploads go
/// on, and land in it.
struct ClosedPrompt {
    var tab: ComposerTab
    let index: Int
}

extension ComposerStore {
    /// Closes a prompt from its ×, and says what was closed when there was something in it.
    func closePrompt(_ index: Int) -> ComposerToast? {
        guard tabs.count > 1, tabs.indices.contains(index) else { return nil }
        let tab = tabs[index]
        let empty = tab.text.allSatisfy(\.isWhitespace) && tab.attachments.isEmpty
        closed = empty ? nil : ClosedPrompt(tab: tab, index: index)
        closeTab(index)
        guard !empty else { return nil }
        return ComposerToast(text: "Prompt closed", detail: "“\(tab.closedPreview)”", action: "Undo", tap: .reopen(tab.id))
    }

    /// Undo: the prompt goes back in its place with all it held.
    func reopenPrompt(_ id: UUID) {
        guard let back = closed, back.tab.id == id else { return }
        closed = nil
        let index = min(back.index, tabs.count)
        tabs.insert(back.tab, at: index)
        activeIndex = index
    }

    /// Its toast is gone: what only it held is let go.
    func forgetClosed(except id: UUID?) {
        guard let closed, closed.tab.id != id else { return }
        self.closed = nil
        pruneFileSources()
    }
}

private extension ComposerTab {
    var closedPreview: String {
        let line = text.promptPreview
        return line.isEmpty ? preview : line
    }
}
