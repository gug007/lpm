import Foundation
import Observation

/// What a turn's undo says once it's asked for: working on it, done with an Undo
/// and a line for the agent, or why not. Shown over its tab.
struct TurnToast: Equatable, Identifiable {
    let id = UUID()
    let terminal: String
    let text: String
    /// Why not, under it.
    var detail: String?
    /// Still going: no buttons yet, and it stays up.
    var busy = false
    /// The copy that puts the files back, for its Undo.
    var undo: String?
    /// What its "Tell the agent" writes in the composer.
    var tell: String?

    var spoken: String { [text, detail].compactMap { $0 }.joined(separator: ". ") }

    /// One that offers Undo stays long enough to reach it, as the desktop's does.
    var visibleFor: Duration { undo == nil ? .seconds(6) : .seconds(10) }
}

/// The undo asked about and the toast it shows, and the Mac's answers waiting on
/// their requests.
@Observable @MainActor final class UndoTurnStore {
    var ask: UndoTurnAsk?
    var toast: TurnToast?
    /// Tabs whose undo is asking the Mac what it would do.
    var checking: Set<String> = []
    @ObservationIgnored let lists = MacRequests<[TurnCheckpoint]>(timeout: .seconds(20))
    @ObservationIgnored let plans = MacRequests<UndoPlan>(timeout: .seconds(30))
    @ObservationIgnored let undos = MacRequests<String>(timeout: .seconds(60))
    @ObservationIgnored let redos = MacRequests<Bool>(timeout: .seconds(60))
    @ObservationIgnored private var goes: Task<Void, Never>?
    @ObservationIgnored private let stays: (TurnToast) -> Duration

    init(stays: @escaping (TurnToast) -> Duration = \.visibleFor) {
        self.stays = stays
    }

    func reset() {
        ask = nil
        goes?.cancel()
        toast = nil
        checking = []
        failAll()
    }

    func failAll() {
        lists.failAll()
        plans.failAll()
        undos.failAll()
        redos.failAll()
    }

    /// The toast shown over `terminal`'s tab, unless another took its place. Its time
    /// runs out with its tab off screen too, or its Undo would be there days later.
    func show(_ toast: TurnToast) {
        self.toast = toast
        goes?.cancel()
        guard !toast.busy else { return }
        let time = stays(toast)
        goes = Task { [weak self] in
            try? await Task.sleep(for: time)
            if !Task.isCancelled { self?.dismiss(toast.id) }
        }
    }

    func dismiss(_ id: UUID) {
        if toast?.id == id { toast = nil }
    }
}
