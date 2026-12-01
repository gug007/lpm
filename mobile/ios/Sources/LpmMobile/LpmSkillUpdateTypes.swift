import Foundation

// Where each global skill not made in lpm came from, and whether its source has a
// newer version. See ../../PROTOCOL.md ("lpmSkillUpdates").

struct LpmSkillSource: Equatable {
    let name: String
    /// "skills" for one `npx skills add` installed, "git" for one linked in from a clone.
    let kind: String
    /// The repository (`owner/repo`) or the clone's folder.
    let label: String
    let updateAvailable: Bool
    /// Why its source couldn't be asked.
    let problem: String?

    var kindTitle: String { kind == "git" ? "Git clone" : "skills.sh" }

    init(_ o: [String: Any]) {
        name = o["name"] as? String ?? ""
        kind = o["kind"] as? String ?? ""
        label = o["label"] as? String ?? ""
        updateAvailable = o["updateAvailable"] as? Bool ?? false
        problem = (o["problem"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }
}

struct LpmSkillUpdates: Equatable {
    let sources: [LpmSkillSource]
    /// When the Mac last asked the sources (unix millis), nil before the first time.
    let checkedAt: Int?

    func source(_ name: String) -> LpmSkillSource? { sources.first { $0.name == name } }

    func updateAvailable(_ name: String) -> Bool { source(name)?.updateAvailable == true }

    init(_ o: [String: Any]) {
        sources = (o["sources"] as? [[String: Any]] ?? []).map(LpmSkillSource.init)
        checkedAt = (o["checkedAt"] as? NSNumber)?.intValue
    }
}

/// What `lpmSkillUpdate` got: the ones it updated, and the sentence to show for each
/// one it couldn't.
struct LpmSkillUpdateResult {
    let updated: [String]
    let failed: [(name: String, error: String)]

    init(_ o: [String: Any]) {
        updated = o["updated"] as? [String] ?? []
        failed = (o["failed"] as? [[String: Any]] ?? []).map {
            ($0["name"] as? String ?? "", $0["error"] as? String ?? "")
        }
    }
}

extension Wire {
    static func lpmSkillShare(project: String, name: String, shared: Bool, reqId: String) -> String {
        json(["t": "lpmSkillShare", "project": project, "name": name, "shared": shared, "reqId": reqId])
    }

    static func lpmSkillUpdates(project: String, force: Bool, reqId: String) -> String {
        json(["t": "lpmSkillUpdates", "project": project, "force": force, "reqId": reqId])
    }

    static func lpmSkillUpdate(project: String, names: [String], reqId: String) -> String {
        json(["t": "lpmSkillUpdate", "project": project, "names": names, "reqId": reqId])
    }
}
