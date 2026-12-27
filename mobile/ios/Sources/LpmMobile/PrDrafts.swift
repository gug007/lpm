import Foundation

/// The pull request being written for each branch, kept on this phone so that closing its
/// sheet doesn't lose it (the desktop's `prDrafts.ts`).
@MainActor
final class PrDrafts {
    struct Draft: Codable, Equatable {
        var title: String
        var body: String
        var savedAt: Date

        fileprivate var hasText: Bool {
            !(title + body).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    static let shared = PrDrafts()

    private static let key = "prDrafts"
    private static let kept: TimeInterval = 14 * 24 * 60 * 60
    private let defaults: UserDefaults
    private var loaded: [String: Draft]?

    init(_ defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    /// `mac` is the computer the project is on: two can have one of the same name.
    static func place(mac: UUID?, project: String, branch: String) -> String {
        [mac?.uuidString ?? "", project, branch].joined(separator: "\n")
    }

    func draft(_ place: String, now: Date = Date()) -> Draft? { saved(now)[place] }

    func save(_ place: String, title: String, body: String, now: Date = Date()) {
        var all = saved(now)
        // Bringing a draft back isn't writing it: it keeps the time it was written.
        if let kept = all[place], kept.title == title, kept.body == body { return }
        let draft = Draft(title: title, body: body, savedAt: now)
        all[place] = draft.hasText ? draft : nil
        loaded = all
        defaults.set(try? JSONEncoder().encode(all), forKey: Self.key)
    }

    func clear(_ place: String) { save(place, title: "", body: "") }

    private func saved(_ now: Date) -> [String: Draft] {
        let all = loaded ?? stored()
        loaded = all
        return all.filter { now.timeIntervalSince($0.value.savedAt) < Self.kept }
    }

    private func stored() -> [String: Draft] {
        guard let data = defaults.data(forKey: Self.key) else { return [:] }
        return (try? JSONDecoder().decode([String: Draft].self, from: data)) ?? [:]
    }
}
