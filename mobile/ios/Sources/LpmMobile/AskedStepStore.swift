import SwiftUI

/// The step the question on screen asks to approve, for its row to say it waits rather
/// than runs, and when each was let go on: the transcript only has when it was called.
struct AskedStep: Equatable {
    var id: String?
    var answered: [String: Date] = [:]

    /// Whether `item` waits for the answer.
    func waits(_ item: ConversationItem, live: Bool) -> Bool {
        live && id == item.id && item.tool?.state == .running
    }

    /// An edit still to approve shows whole on the card that asks, and only there.
    func withholds(_ tool: ConversationTool) -> Bool { id != nil && tool.state == .running }

    /// When a call began to run: as the Mac says, else when it was approved or called.
    func since(_ item: ConversationItem) -> Date? { item.tool?.began ?? answered[item.id] ?? item.at }
}

extension EnvironmentValues {
    @Entry var askedStep = AskedStep()
}

/// The steps approved lately in every chat, and those still asked about. The desktop's
/// store/askedStep.ts.
@Observable @MainActor final class AskedStepStore {
    private static let kept = 20
    private(set) var answered: [String: Date] = [:]
    @ObservationIgnored private var asked: [String: String] = [:]

    /// The card on `terminal` asks about `step` now; nil once it's answered.
    func note(_ terminal: String, _ step: String?, now: Date = .now) {
        let before = asked[terminal]
        guard before != step else { return }
        asked[terminal] = step
        var answered = answered.filter { $0.key != step }
        if let before { answered[before] = now }
        if answered.count > Self.kept, let oldest = answered.min(by: { $0.value < $1.value }) {
            answered[oldest.key] = nil
        }
        if answered != self.answered { self.answered = answered }
    }

    /// The card is no longer drawn: nothing tells when its question is answered.
    func forget(_ terminal: String) { asked[terminal] = nil }

    func reset() {
        asked = [:]
        answered = [:]
    }
}
