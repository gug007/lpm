import Foundation

/// What the History screen lists: a project's prompts or every one's, searched and filtered.
struct HistoryQuery: Equatable {
    var project: String?
    var search: String?
    var favoritesOnly = false
    var folder: String?
    /// The Mac lists drafts among the rest; the screen shows only them.
    var draftsOnly = false

    /// Which sends of a prompt its row stands for.
    var scope: String { project == nil ? "all" : "project" }

    func shown(_ items: [HistoryItem]) -> [HistoryItem] {
        draftsOnly ? items.filter(\.isDraft) : items
    }
}

/// The messages just deleted on the History screen, as `model.historyDeletes`: the toast
/// that offers Undo, which hands them back to the Mac as it gave them.
@Observable @MainActor
final class HistoryDeletes {
    private struct Deleted {
        let message: [String: Any]
        /// The list it was deleted from.
        let query: HistoryQuery
    }

    @ObservationIgnored weak var model: AppModel?
    var toast: ComposerToast?
    /// Those the toast `offered` puts back.
    @ObservationIgnored private var kept: [Deleted] = []
    @ObservationIgnored private var offered: UUID?
    /// The list moved on from the one a message came back to: it's asked for again.
    @ObservationIgnored private var reloads = false

    /// `deleted` is nil where there's nothing to put back: an older Mac's answer too.
    func answered(_ deleted: [String: Any]?, error: String?) {
        guard let model, model.historyActive else { return }
        if let error {
            toast = ComposerToast(text: "Couldn't delete the message: \(error)")
            model.reloadHistory()
            return
        }
        guard let deleted else { return }
        if toast == nil || toast?.id != offered { kept = [] }
        kept.append(Deleted(message: deleted, query: model.historyQuery))
        let words = HistoryItem(deleted).text.promptPreview
        let toast = kept.count > 1
            ? ComposerToast(text: "\(kept.count) messages deleted", action: "Undo")
            : ComposerToast(text: "Message deleted", detail: words.isEmpty ? nil : "“\(words)”", action: "Undo")
        offered = toast.id
        self.toast = toast
    }

    func undo() {
        guard let model else { return }
        for deleted in kept {
            if deleted.query != model.historyQuery || !model.putBackHistory(HistoryItem(deleted.message)) { reloads = true }
            model.client?.historyRestore(deleted.message)
        }
        forget()
    }

    func restored(error: String?) {
        guard let model, model.historyActive else { return }
        if let error { toast = ComposerToast(text: "Couldn't put the message back: \(error)") }
        if error != nil || reloads { model.reloadHistory() }
        reloads = false
    }

    /// The screen closed: what was deleted stays so.
    func forget() {
        kept = []
        offered = nil
        toast = nil
    }
}
