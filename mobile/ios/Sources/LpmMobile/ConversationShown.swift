import Foundation

/// What a conversation's screen draws from its entries.
struct ConversationShown {
    var rows: [ConversationRow] = []
    /// The row the "New" divider goes above.
    var newRow: String?
    /// The live turn's to-do list.
    var plan: [ConversationTodo]?
    var links = ConversationFileLinks(files: [])
    var entries: [String] = []
    /// The newest entry in a few words, for the button back to the end.
    var newest: String?
}

/// Makes the screen's rows again only when the entries, the agent's state or the
/// "New" divider changed. The screen is drawn again far more often than that: with
/// every other tab's frame and every status the Mac pushes.
@MainActor
final class ConversationShownCache {
    private var items: [ConversationItem]?
    private var live = false
    private var firstNew: String?
    private var files: Set<String> = []
    private var shown = ConversationShown()

    func shown(_ items: [ConversationItem], live: Bool, firstNew: String?) -> ConversationShown {
        // An unchanged list is the same array, which compares at once.
        if let made = self.items, made == items, live == self.live, firstNew == self.firstNew { return shown }
        let rows = ConversationRow.rows(items, live: live, splitAt: firstNew)
        let files = ConversationFileLinks.files(items)
        // The same links while no new file comes in, so the answers needn't be drawn again.
        if self.items == nil || files != self.files { shown.links = ConversationFileLinks(files: files) }
        shown.rows = rows
        shown.newRow = firstNew.flatMap { id in rows.first { $0.holds(id) }?.id }
        shown.plan = live ? livePlan(items) : nil
        shown.entries = items.map(\.id)
        shown.newest = items.last?.preview
        self.items = items
        self.live = live
        self.firstNew = firstNew
        self.files = files
        return shown
    }
}
