import Foundation

/// The tabs whose waiting card is on screen (Android's `AgentDialogWait`): a question
/// answered on the Mac, or the next one asked in the same wait, draws without a report
/// of its own, so the screen is read again, at most once a second, while the terminal
/// draws, and every few seconds where it isn't streamed here, as in the project list.
/// Read only while the app is on screen and linked, at once when it comes back, and once per tab
/// however many of its cards show.
@MainActor
final class AgentDialogWait {
    /// Reads `terminal`'s screen for its waiting card.
    var ask: (_ project: String, _ terminal: String) -> Void = { _, _ in }
    /// Whether the app is on screen, with a link to read over.
    var onScreen: () -> Bool = { true }

    private let timers: GenerationTimeout<String>
    /// Their project, by terminal id.
    private var waiting: [String: String] = [:]
    /// The cards on screen for each of them; the first one reads.
    private var cards: [String: [UUID]] = [:]
    /// The wait each of them was first read for.
    private var firstRead: [String: String] = [:]
    /// Terminals that drew since their question was last asked for.
    private var drawn: Set<String> = []
    /// Terminals read again since the last slow look.
    private var asked: Set<String> = []
    /// Cards waiting for the app to come back.
    private var away: [UUID: CheckedContinuation<Void, Never>] = [:]

    /// How often, at most, a terminal that drew is read again.
    private let read: TimeInterval
    /// How often a terminal that isn't streamed here is read again.
    private let look: Duration

    init(timers: GenerationTimeout<String>, read: TimeInterval = 1, look: Duration = .seconds(3)) {
        self.timers = timers
        self.read = read
        self.look = look
    }

    /// Reads `terminal`'s screen as it draws until the card leaves the screen: `quick`
    /// first, unless another card of the same wait did, then a look every few seconds.
    func follow(project: String, terminal: String, key: String, quick: () async -> Void) async {
        let card = UUID()
        waiting[terminal] = project
        cards[terminal, default: []].append(card)
        defer { leave(card, terminal) }
        if firstRead[terminal] != key {
            firstRead[terminal] = key
            await quick()
        }
        while !Task.isCancelled {
            if await shown(card), !Task.isCancelled, leads(card, terminal) {
                asked.remove(terminal)
                ask(project, terminal)
            }
            try? await Task.sleep(for: look)
            guard !Task.isCancelled, onScreen(), leads(card, terminal) else { continue }
            if asked.remove(terminal) == nil { ask(project, terminal) }
        }
    }

    /// Waits while the app is away. True when it had to.
    @discardableResult
    func shown(_ card: UUID = UUID()) async -> Bool {
        guard !onScreen() else { return false }
        await withTaskCancellationHandler {
            await withCheckedContinuation { back in
                if onScreen() || Task.isCancelled { back.resume() } else { away[card] = back }
            }
        } onCancel: {
            Task { @MainActor in self.away.removeValue(forKey: card)?.resume() }
        }
        return true
    }

    /// The app came on screen, or its link came back: read once both have.
    func cameBack() {
        guard onScreen() else { return }
        let back = away
        away = [:]
        back.values.forEach { $0.resume() }
    }

    func drew(_ terminal: String) {
        guard let project = waiting[terminal], onScreen(), drawn.insert(terminal).inserted else { return }
        timers.arm("wait/\(terminal)", seconds: read) { [weak self] in
            guard let self, self.drawn.remove(terminal) != nil, self.onScreen() else { return }
            self.asked.insert(terminal)
            self.ask(project, terminal)
        }
    }

    func reset() {
        drawn = []
        asked = []
    }

    private func leads(_ card: UUID, _ terminal: String) -> Bool {
        cards[terminal]?.first == card
    }

    private func leave(_ card: UUID, _ terminal: String) {
        cards[terminal]?.removeAll { $0 == card }
        guard cards[terminal]?.isEmpty != false else { return }
        cards[terminal] = nil
        waiting[terminal] = nil
        firstRead[terminal] = nil
        drawn.remove(terminal)
        asked.remove(terminal)
    }
}
