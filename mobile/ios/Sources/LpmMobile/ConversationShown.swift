import Foundation

/// What a conversation's screen draws from its entries.
struct ConversationShown {
    var rows: [ConversationRow] = []
    /// The row the "New" divider goes above.
    var newRow: String?
    /// The reply the session ends on; nil when its last turn left none.
    var reply: String?
    /// The live turn's to-do list.
    var plan: [ConversationTodo]?
    var links = ConversationFileLinks(files: [])
    var entries: [String] = []
    /// The newest entry in a few words, for the button back to the end.
    var newest: String?
    /// How long each stopped turn ran, by its notice.
    var stopped: [String: Int] = [:]
    /// The newest compacted notice, which ends in how much context is left now.
    var compaction: String?
    /// The agent's status as of the entries (`ConversationPace`): a call without its
    /// result is going on now.
    var live = false
    /// The newest turn goes on, rather than the one the agent finished.
    var working = false
}

/// Makes the screen's rows again only when the entries, the agent's state or the
/// "New" divider changed. The screen is drawn again far more often than that: with
/// every other tab's frame and every status the Mac pushes.
@MainActor
final class ConversationShownCache {
    private var items: [ConversationItem]?
    private var working = false
    private var firstNew: String?
    private var forks: [ConversationForkMark] = []
    private var pace = ConversationPace()
    private var files: Set<String> = []
    private var shown = ConversationShown()

    /// `live` is the agent's status now, and `settled` that status once it's held for
    /// `ConversationPace.wait`.
    func shown(_ items: [ConversationItem], live: Bool, settled: Bool? = nil,
               firstNew: String?, forks: [ConversationForkMark] = []) -> ConversationShown {
        pace.read(items, status: live, settled: settled)
        shown.live = pace.live
        let working = pace.working
        // An unchanged list is the same array, which compares at once.
        if let made = self.items, made == items, working == self.working, firstNew == self.firstNew,
           forks == self.forks { return shown }
        let rows = ConversationRow.rows(items, live: working, splitAt: firstNew, forks: forks)
        let files = ConversationFileLinks.files(items)
        // The same links while no new file comes in, so the answers needn't be drawn again.
        if self.items == nil || files != self.files { shown.links = ConversationFileLinks(files: files) }
        shown.rows = rows
        shown.newRow = firstNew.flatMap { id in rows.first { $0.holds(id) }?.id }
        shown.reply = ConversationRow.lastReply(rows)
        shown.plan = working ? livePlan(items) : nil
        shown.working = working
        shown.entries = items.map(\.id)
        shown.newest = items.last?.preview
        shown.stopped = ConversationNotices.stoppedAfter(items)
        shown.compaction = items.last {
            if case .notice(_, .compacted?) = $0.kind { return true }
            return false
        }?.id
        self.items = items
        self.working = working
        self.firstNew = firstNew
        self.forks = forks
        self.files = files
        return shown
    }
}
