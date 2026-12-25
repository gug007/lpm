import Foundation

/// One thing a project is missing before its services can run, as the Mac found
/// it (startcheck/): packages nobody installed, an env file nobody copied, a tool
/// that isn't there, a database that isn't up. The words come from the Mac.
struct StartItem: Identifiable, Equatable {
    let id: String
    let title: String
    let detail: String
    /// What the button that sorts it out says; nil when lpm can't.
    let action: String?
    /// What that button runs in a tab on the Mac.
    let command: String?
    /// It was run, and hasn't done its work yet.
    let started: Bool

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, let title = o["title"] as? String else { return nil }
        self.id = id
        self.title = title
        detail = o["detail"] as? String ?? ""
        action = o["action"] as? String
        command = o["command"] as? String
        started = o["started"] as? Bool ?? false
    }

    static func list(_ value: Any?) -> [StartItem]? {
        (value as? [[String: Any]])?.compactMap(StartItem.init)
    }
}

/// A start waiting on what's missing. No items left means it's ready to start.
struct HeldStart: Identifiable, Equatable {
    let project: String
    let label: String
    let profile: String
    /// The one service that starts, with what it depends on; empty for the project.
    var service = ""
    var items: [StartItem]
    var id: String { project }
    var name: String { service.isEmpty ? label : service }

    var title: String {
        if items.isEmpty { return "\(name) is ready to start" }
        return "\(items.count) \(items.count == 1 ? "thing" : "things") to sort out before \(name) can start"
    }
}

/// What each project was started without, chosen with Start anyway, so the same
/// things don't hold it back on every start. Anything new still does.
struct StartAnyway {
    static let key = "lpm.startAnyway"
    var defaults = UserDefaults.standard

    func known(_ project: String) -> Set<String> {
        Set((defaults.dictionary(forKey: Self.key)?[project] as? [String]) ?? [])
    }

    func remember(_ project: String, _ items: [StartItem]) {
        var all = defaults.dictionary(forKey: Self.key) ?? [:]
        all[project] = known(project).union(items.map(\.id)).sorted()
        defaults.set(all, forKey: Self.key)
    }
}

extension Wire {
    /// Only for a Mac whose `features` has "startCheck", as is the next.
    /// `service` asks about that one's ports alone, and needs "startCheckService".
    static func startCheck(project: String, profile: String, service: String = "") -> String {
        var frame = ["t": "startCheck", "project": project, "profile": profile]
        if !service.isEmpty { frame["service"] = service }
        return json(frame)
    }

    static func startFix(project: String, profile: String, id: String) -> String {
        json(["t": "startFix", "project": project, "profile": profile, "id": id])
    }
}
