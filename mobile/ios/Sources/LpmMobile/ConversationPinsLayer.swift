import SwiftUI

/// A chat's pins: their count on the prompt line, which is there from the chat's start
/// while there are any and beside the list rather than over it, the way back to each, and
/// what its messages pin with. One not loaded yet is loaded back to first, and one folded
/// into a turn's work has the work opened.
struct ConversationPinsLayer: ViewModifier {
    @Environment(AppModel.self) private var model
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
    let source: AnswerSource
    /// Nil where the Mac can't keep them.
    let pins: [ConversationPin]?
    let placed: [PlacedPin]
    let rows: [ConversationRow]
    let top: ConversationTopRow
    let seesEnd: Bool
    @Binding var opened: Set<String>
    @Binding var reveal: ConversationReveal?
    @State private var pinning = ConversationPinning()
    /// The pin whose message was just loaded back to, or its work opened, until it's drawn.
    @State private var wanted: String?

    func body(content: Content) -> some View {
        content
            .environment(pinning)
            .safeAreaInset(edge: .top, spacing: 0) {
                if !placed.isEmpty {
                    ConversationPinnedPromptOver(
                        rows: rows, top: top, room: conversationRowGap, seesEnd: seesEnd,
                        pins: ConversationPinsChip(placed: placed, pinning: pinning, onGo: go, onUnpin: unpin)
                    ) { reveal = .top(of: $0) }
                }
            }
            .onChange(of: pins?.map(\.id), initial: true) { _, ids in
                pinning.pinned = ids.map(Set.init)
                pinning.toggle = toggle
            }
            .onChange(of: wanted.flatMap { id in placed.first { $0.id == id && $0.row != nil && !foldsAway($0) } }) { _, found in
                guard let found else { return }
                wanted = nil
                go(found)
            }
            .task(id: pinning.arrived) {
                guard pinning.arrived != nil else { return }
                try? await Task.sleep(for: .milliseconds(1900))
                guard !Task.isCancelled else { return }
                pinning.arrived = nil
            }
    }

    /// Once its work is open, the detailed view has the message on a row of its own.
    private func foldsAway(_ pin: PlacedPin) -> Bool { pin.folded && mode == .detailed }

    private func go(_ pin: PlacedPin) {
        guard pinning.finding == nil else { return }
        if let row = pin.row {
            if pin.folded { opened.insert(row) }
            if foldsAway(pin) {
                wanted = pin.id
                return
            }
            reveal = ConversationReveal(row, within: ConversationPinTop.id(pin.id))
            pinning.arrived = ConversationPinning.Arrival(pin.id)
            return
        }
        pinning.finding = pin.id
        Task {
            let there = await model.conversations.loadBack(source, to: pin.id)
            pinning.finding = nil
            if there { wanted = pin.id }
        }
    }

    private func toggle(_ id: String, _ at: Date?, _ text: String) {
        if pinning.pinned?.contains(id) == true { return unpin(id) }
        change { await model.conversations.pin(source, item: id, at: at, text: text) }
    }

    private func unpin(_ id: String) {
        change { await model.conversations.unpin(source, item: id) }
    }

    private func change(_ run: @escaping () async -> String?) {
        Task { if let error = await run() { model.actionError = error } }
    }
}
