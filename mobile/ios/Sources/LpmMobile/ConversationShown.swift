import Foundation

/// What a conversation's screen draws from its entries.
struct ConversationShown {
    /// All of the conversation's rows, and those the reader's view of the chat draws.
    var rows: [ConversationRow] = []
    var drawn: [ConversationDrawnRow] = []
    var viewed: [ConversationRow] = []
    /// What pins are placed in (`pinnable(_:as:)`).
    var pinnable: [ConversationRow] = []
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

/// Makes the screen's rows again only when the entries, the agent's state, the "New"
/// divider or how much of the work shows changed. The screen is drawn again far more often than that: with
/// every other tab's frame and every status the Mac pushes.
@MainActor
final class ConversationShownCache {
    private var items: [ConversationItem]?
    private var working = false
    private var firstNew: String?
    private var forks: [ConversationForkMark] = []
    private var unfolded: Set<String> = []
    private var places: [AgentVideoPlace.Key] = []
    private var pace = ConversationPace()
    private var files: Set<String> = []
    private var mode = ConversationViewMode.standard
    /// The turns' work rows the reader opened, or in the detailed view shut.
    private var folds: Set<String> = []
    private var shown = ConversationShown()

    /// `live` is the agent's status now, and `settled` that status once it's held for
    /// `ConversationPace.wait`. The turns in `unfolded` don't fold.
    func shown(_ items: [ConversationItem], live: Bool, settled: Bool? = nil,
               firstNew: String?, forks: [ConversationForkMark] = [], unfolded: Set<String> = [],
               videos: [AgentVideo] = [], as mode: ConversationViewMode = .standard,
               opened: Set<String> = [], shut: Set<String> = []) -> ConversationShown {
        pace.read(items, status: live, settled: settled)
        shown.live = pace.live
        let working = pace.working
        // How far a video is moves none of the rows.
        let places = videos.map(AgentVideoPlace.Key.init)
        // An unchanged list is the same array, which compares at once.
        let same = self.items.map { $0 == items } == true && working == self.working && firstNew == self.firstNew
            && forks == self.forks && unfolded == self.unfolded && places == self.places
        let folds = mode == .focus ? opened : mode == .detailed ? shut : []
        if same, mode == self.mode, folds == self.folds { return shown }
        if !same {
            make(items, working: working, firstNew: firstNew, forks: forks, unfolded: unfolded, places: places)
        }
        self.mode = mode
        self.folds = folds
        shown.drawn = ConversationRow.drawn(shown.rows, as: mode, opened: opened, shut: shut)
        shown.viewed = shown.drawn.map(\.row)
        shown.pinnable = shown.drawn.pinnable(shown.rows, as: mode)
        shown.newRow = firstNew.flatMap { shown.drawn.row(at: $0, of: shown.rows) }
        // The focus view leaves out the to-do list too, and counts only what it shows.
        let told = mode == .focus ? items.filter(\.isSaid) : items
        shown.plan = working && mode != .focus ? livePlan(items) : nil
        shown.entries = told.map(\.id)
        shown.newest = told.last?.preview
        return shown
    }

    private func make(_ items: [ConversationItem], working: Bool, firstNew: String?, forks: [ConversationForkMark],
                      unfolded: Set<String>, places: [AgentVideoPlace.Key]) {
        let turns = ConversationRow.rows(working ? ConversationAsk.withoutQuestion(items) : items, live: working,
                                         splitAt: firstNew, forks: forks, unfolded: unfolded)
        let rows = places.isEmpty ? turns : ConversationRow.with(places, in: turns, items: items)
        let files = ConversationFileLinks.files(items)
        // The same links while no new file comes in, so the answers needn't be drawn again.
        if self.items == nil || files != self.files { shown.links = ConversationFileLinks(files: files) }
        shown.rows = rows
        shown.reply = ConversationRow.lastReply(rows)
        shown.working = working
        shown.stopped = ConversationNotices.stoppedAfter(items)
        shown.compaction = items.last {
            if case .notice(_, .compacted?) = $0.kind { return true }
            return false
        }?.id
        self.items = items
        self.working = working
        self.firstNew = firstNew
        self.forks = forks
        self.unfolded = unfolded
        self.places = places
        self.files = files
    }
}
