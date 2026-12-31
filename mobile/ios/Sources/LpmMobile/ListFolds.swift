import Foundation

/// The folders and computers of the projects list opened or closed on this phone, by
/// the Mac they belong to. The Mac isn't told, and one never touched here follows
/// the Mac's own state.
@Observable @MainActor
final class ListFolds {
    private static let storeKey = "lpm.listFolds"

    private var open: [String: [String: Bool]]
    @ObservationIgnored private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        open = defaults.dictionary(forKey: Self.storeKey) as? [String: [String: Bool]] ?? [:]
    }

    func isOpen(_ id: String, on mac: UUID?) -> Bool? {
        mac.flatMap { open[$0.uuidString]?[id] }
    }

    /// Kept only for the `saved` Macs, so a removed one's go with the next change and
    /// Demo Mode, which saves none, leaves nothing behind.
    func set(_ id: String, open isOpen: Bool, on mac: UUID?, saved: [UUID]) {
        guard let mac else { return }
        open[mac.uuidString, default: [:]][id] = isOpen
        let keys = Set(saved.map(\.uuidString))
        guard !keys.isEmpty else { return }
        defaults.set(open.filter { keys.contains($0.key) }, forKey: Self.storeKey)
    }
}

extension AppModel {
    /// Whether a folder, or a computer's card (`m:<slug>`), was left open or closed
    /// here on the active Mac's list; nil when it was never touched.
    func foldOpen(_ id: String) -> Bool? { listFolds.isOpen(id, on: activeMacId) }

    func setFold(_ id: String, open: Bool) {
        listFolds.set(id, open: open, on: activeMacId, saved: demoMode ? [] : macs.map(\.localId))
    }
}
