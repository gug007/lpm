import Foundation

/// What this phone keeps of the other computers in the projects list for while one
/// of them is away: the projects it last saw there, and the step pressed to bring
/// it back until it's known how that went. Names only, so nothing of it reads as
/// live.
@Observable @MainActor
final class AwayComputers {
    struct SeenProject: Codable, Equatable {
        let name: String
        let label: String
        let parentName: String

        init(_ p: Project) {
            (name, label, parentName) = (p.name, p.label, p.parentName)
        }

        var project: Project { Project(["name": name, "label": label, "parentName": parentName]) }
    }

    struct Seen: Codable, Equatable {
        var projects: [SeenProject]
        var at: Date
    }

    private static let storeKey = "lpm.awayProjects"
    /// How far behind "last seen" may lag while a computer stays connected.
    private static let freshFor: TimeInterval = 5 * 60

    private(set) var seen: [String: Seen]
    /// What a pressed Wake or Reconnect is doing, by section.
    private(set) var trying: [String: MachineTrouble] = [:]
    @ObservationIgnored private var tries: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private var written: [String: Seen]

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        written = defaults.data(forKey: Self.storeKey)
            .flatMap { try? JSONDecoder().decode([String: Seen].self, from: $0) } ?? [:]
        seen = written
    }

    /// A machine of the live Mac's is kept under that Mac, one paired here under itself.
    static func key(source: String, slug: String) -> String { "\(source)/\(slug)" }
    static func key(_ mac: MacRecord) -> String { mac.localId.uuidString }

    func saw(_ projects: [Project], on key: String, at now: Date = Date()) {
        let list = projects.map(SeenProject.init)
        if let old = seen[key], old.projects == list, now.timeIntervalSince(old.at) < Self.freshFor { return }
        seen[key] = Seen(projects: list, at: now)
        save()
    }

    /// It was connected until now.
    func left(_ key: String, at now: Date = Date()) {
        guard seen[key] != nil else { return }
        seen[key]?.at = now
        save()
    }

    /// Forget every computer whose key `gone` picks.
    func forget(where gone: (String) -> Bool) {
        let kept = seen.filter { !gone($0.key) }
        guard kept.count != seen.count else { return }
        seen = kept
        save()
    }

    /// The live Mac listed its machines: remember what the connected ones hold,
    /// and drop the ones it no longer has.
    func listed(_ machines: [RemoteMachine], before: [RemoteMachine], source: String) {
        let connected = Set(before.filter(\.isConnected).map(\.slug))
        for m in machines {
            let key = Self.key(source: source, slug: m.slug)
            if m.isConnected {
                if let projects = m.projects { saw(projects, on: key) }
            } else if connected.contains(m.slug) {
                left(key)
            }
            settle(m.slug)
        }
        let slugs = Set(machines.map { Self.key(source: source, slug: $0.slug) })
        forget { $0.hasPrefix(source + "/") && !slugs.contains($0) }
    }

    // MARK: steps

    func start(_ now: MachineTrouble, on section: String, following task: Task<Void, Never>? = nil) {
        settle(section)
        trying[section] = now
        tries[section] = task
    }

    /// Whether the pressed step is still under way.
    func isTrying(_ now: MachineTrouble, on section: String) -> Bool { trying[section] == now }

    /// It's known how the step went, so the computer speaks for itself again.
    func settle(_ section: String) {
        tries.removeValue(forKey: section)?.cancel()
        if trying[section] != nil { trying[section] = nil }
    }

    private func save() {
        let kept = seen.filter { !$0.key.hasPrefix(DemoServer.serverId + "/") }
        guard kept != written, let data = try? JSONEncoder().encode(kept) else { return }
        written = kept
        defaults.set(data, forKey: Self.storeKey)
    }
}
