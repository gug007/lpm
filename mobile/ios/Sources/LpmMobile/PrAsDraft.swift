import Foundation

/// The projects whose last pull request from this phone was opened as a draft, where the
/// next one starts on the same choice (the desktop's `store/prDraft.ts`).
struct PrAsDraft {
    private static let key = "prAsDraft"
    let defaults: UserDefaults
    private let place: String

    /// `mac` is the computer the project is on: two can have one of the same name.
    init(mac: UUID?, project: String, defaults: UserDefaults = .standard) {
        place = [mac?.uuidString ?? "", project].joined(separator: "\n")
        self.defaults = defaults
    }

    var on: Bool { kept.contains(place) }

    func remember(_ draft: Bool) {
        guard draft != on else { return }
        defaults.set(draft ? kept + [place] : kept.filter { $0 != place }, forKey: Self.key)
    }

    private var kept: [String] { defaults.stringArray(forKey: Self.key) ?? [] }
}
