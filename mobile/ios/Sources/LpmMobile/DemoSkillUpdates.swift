import Foundation

extension DemoWorld {
    /// Where a global skill not made in lpm came from (lpm_skill_sources.rs).
    struct SkillSource {
        var name: String
        var kind: String
        var label: String
        var updateAvailable: Bool
        /// What its newer version says in place of the preview, and where it is.
        var newer: SkillNewer?
    }

    struct SkillNewer {
        var preview: String
        var others: [String]
        var url: String
    }

    /// The desktop's sample: find-docs from skills.sh with a newer version there, and
    /// playwright-cli linked in from a clone that's up to date.
    static let skillSourcesSeed = [
        SkillSource(name: "find-docs", kind: "skills", label: "acme/agent-skills", updateAvailable: true,
                    newer: SkillNewer(preview: "Find the official docs for the version this project uses.\nQuote the relevant section and link to it.",
                                      others: ["references/sites.md"],
                                      url: "https://github.com/acme/agent-skills/tree/HEAD/skills/find-docs")),
        SkillSource(name: "playwright-cli", kind: "git", label: "~/code/agent-skills", updateAvailable: false),
    ]
}

/// Demo handlers for sharing the global list's other skills and updating them from
/// their source (lpm_skill_updates.rs, and the desktop demo's skillUpdates.ts). The
/// sources are checked once, on the first ask, and an update reaches its source's
/// version at once.
extension DemoServer {
    private static let skillVerbs = ["lpmSkillShare", "lpmSkillUpdates", "lpmSkillChanges", "lpmSkillUpdate"]

    func registerSkillUpdateHandlers() {
        for verb in Self.skillVerbs {
            register(verb) { [weak self] o in self?.answerSkills(verb, o) }
        }
    }

    private func answerSkills(_ verb: String, _ o: [String: Any]) {
        let project = o["project"] as? String ?? ""
        let reply = commandReply(verb, project, o) { try skillsReply(verb, project, o) }
        // An update runs the source's own tool on the Mac, and What changed asks the
        // source, so both take a moment.
        let delay = verb == "lpmSkillUpdate" ? 1.5 : verb == "lpmSkillChanges" ? 0.6 : 0.2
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
        case "lpmSkillChanges":
            return ["changes": try skillChanges(o["name"] as? String ?? "")]
        case "lpmSkillUpdate":
            var updated: [String] = []
            var failed: [[String: Any]] = []
            let listed = listedSources()
            for name in o["names"] as? [String] ?? [] {
                if listed.contains(name), let i = world.skillSources.firstIndex(where: { $0.name == name }) {
                    world.skillSources[i].updateAvailable = false
                    if let newer = world.skillSources[i].newer,
                       let at = world.commandsGlobal.others.firstIndex(where: { $0.name == name }) {
                        world.commandsGlobal.others[at].preview = newer.preview
                    }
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

    /// The one line of the skill's preview, as its newer version words it.
    private func skillChanges(_ name: String) throws -> [String: Any] {
        guard let skill = world.commandsGlobal.others.first(where: { $0.name == name }),
              let newer = world.skillSources.first(where: { $0.name == name })?.newer
        else { throw DemoCommandError("/\(name) has no source lpm can compare it with.") }
        var diff = ""
        if skill.preview != newer.preview {
            let old = skill.preview.split(separator: "\n").map { "-\($0)" }
            let new = newer.preview.split(separator: "\n").map { "+\($0)" }
            diff = (["--- a/SKILL.md", "+++ b/SKILL.md", "@@ -3,\(3 + old.count) +3,\(3 + new.count) @@",
                     " description: \(skill.description)", " ---", " "] + old + new).joined(separator: "\n") + "\n"
        }
        return ["diff": diff, "others": newer.others, "url": newer.url, "problem": NSNull()]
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
