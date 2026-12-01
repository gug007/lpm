import Foundation

extension DemoWorld {
    /// Where a global skill not made in lpm came from (lpm_skill_sources.rs).
    struct SkillSource {
        var name: String
        var kind: String
        var label: String
        var updateAvailable: Bool
    }

    /// The desktop's sample: find-docs from skills.sh with a newer version there, and
    /// playwright-cli linked in from a clone that's up to date.
    static let skillSourcesSeed = [
        SkillSource(name: "find-docs", kind: "skills", label: "acme/agent-skills", updateAvailable: true),
        SkillSource(name: "playwright-cli", kind: "git", label: "~/code/agent-skills", updateAvailable: false),
    ]
}

/// Demo handlers for sharing the global list's other skills and updating them from
/// their source (lpm_skill_updates.rs, and the desktop demo's skillUpdates.ts). The
/// sources are checked once, on the first ask, and an update reaches its source's
/// version at once.
extension DemoServer {
    private static let skillVerbs = ["lpmSkillShare", "lpmSkillUpdates", "lpmSkillUpdate"]

    func registerSkillUpdateHandlers() {
        for verb in Self.skillVerbs {
            register(verb) { [weak self] o in self?.answerSkills(verb, o) }
        }
    }

    private func answerSkills(_ verb: String, _ o: [String: Any]) {
        let project = o["project"] as? String ?? ""
        let reply = commandReply(verb, project, o) { try skillsReply(verb, project, o) }
        // An update runs the source's own tool on the Mac, so it takes a moment.
        let delay = verb == "lpmSkillUpdate" ? 1.5 : 0.2
        pushAfter(delay, reply)
        let changed = verb == "lpmSkillShare" || !(reply["updated"] as? [String] ?? []).isEmpty
        guard reply["ok"] as? Bool == true, changed else { return }
        pushAfter(delay, ["t": "lpmCommandsChanged", "project": ""])
    }

    private func skillsReply(_ verb: String, _ project: String, _ o: [String: Any]) throws -> [String: Any] {
        switch verb {
        case "lpmSkillShare":
            let name = o["name"] as? String ?? ""
            let on = o["shared"] as? Bool == true
            try updateCommands(project, "global") { list in
                guard let i = list.others.firstIndex(where: { $0.name == name }) else {
                    if on { throw DemoCommandError("/\(name) isn't in this list any more.") }
                    return
                }
                list.others[i].shared = on
            }
            return ["lists": commandLists(project)]
        case "lpmSkillUpdate":
            var updated: [String] = []
            var failed: [[String: Any]] = []
            let listed = listedSources()
            for name in o["names"] as? [String] ?? [] {
                if listed.contains(name), let i = world.skillSources.firstIndex(where: { $0.name == name }) {
                    world.skillSources[i].updateAvailable = false
                    updated.append(name)
                } else {
                    failed.append(["name": name, "error": "/\(name) has no source lpm can update it from."])
                }
            }
            return ["updated": updated, "failed": failed, "updates": skillUpdates()]
        default:
            return ["updates": skillUpdates()]
        }
    }

    /// Every source the global list's other skills have; one without a source, or
    /// converted to an lpm skill, isn't listed.
    private func skillUpdates() -> [String: Any] {
        let listed = listedSources()
        let sources = world.skillSources.filter { listed.contains($0.name) }.map { s -> [String: Any] in
            ["name": s.name, "kind": s.kind, "label": s.label, "updateAvailable": s.updateAvailable]
        }
        let checkedAt = world.skillsCheckedAt ?? Int(Date().timeIntervalSince1970 * 1000)
        world.skillsCheckedAt = checkedAt
        return ["sources": sources, "checkedAt": checkedAt]
    }

    private func listedSources() -> Set<String> {
        let others = Set(world.commandsGlobal.others.map(\.name))
        return Set(world.skillSources.map(\.name).filter(others.contains))
    }
}
