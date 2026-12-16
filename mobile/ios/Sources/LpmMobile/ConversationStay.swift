import SwiftUI

/// What became of a prompt sent without scrolling, whose bubble is out of sight.
enum ConversationSentNote { case sent, failed }

/// A reader who sent a prompt without scrolling, left where they are until they're back
/// at the end.
struct ConversationStay: Equatable {
    private(set) var on = false
    /// The turns going on as the prompts went out: they'd fold their work away from under
    /// the reader as the prompts land.
    private(set) var turns: Set<String> = []
    /// The prompt just sent, for the moment that says it went.
    private(set) var sent: UUID?

    /// Prompts went from `was` to `now`, with the turn `live` going on.
    mutating func read(_ was: [PendingPrompt], _ now: [PendingPrompt], live: String?) {
        guard let last = now.last, last.stay, !was.contains(where: { $0.id == last.id }) else { return }
        on = true
        sent = last.id
        if let live { turns.insert(live) }
    }

    mutating func told() { sent = nil }
    mutating func end() { self = ConversationStay() }

    func note(_ sending: [PendingPrompt]) -> ConversationSentNote? {
        if sending.contains(where: { $0.stay && $0.failed }) { return .failed }
        return sent == nil ? nil : .sent
    }
}

struct ConversationStayLayer: ViewModifier {
    let sending: [PendingPrompt]
    let seesEnd: Bool
    /// The prompt of the turn going on now.
    let live: String?
    @Binding var stay: ConversationStay

    private static let told: Duration = .milliseconds(1500)

    func body(content: Content) -> some View {
        content
            .onChange(of: sending) { was, now in
                if !seesEnd { stay.read(was, now, live: live) }
            }
            .onChange(of: seesEnd) { _, now in
                if now, stay.on { stay.end() }
            }
            .task(id: stay.sent) {
                guard stay.sent != nil else { return }
                try? await Task.sleep(for: Self.told)
                if !Task.isCancelled { stay.told() }
            }
    }
}
