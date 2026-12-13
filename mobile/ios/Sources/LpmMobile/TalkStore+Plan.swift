import Foundation

/// What the plan's rows show and offer, from the lists the Mac already sent,
/// and the changes they make. `part` names a part of a plan of several; nil is
/// the plan itself.
extension TalkStore {
    /// The project menu's projects: the ones the sentence could mean, then the rest.
    func projectChoices(_ candidates: [String]) -> [Project] {
        let all = model?.projects ?? []
        var listed = Set<String>()
        let ordered = candidates.compactMap { name in all.first { $0.name == name } } + all
        return ordered.filter { listed.insert($0.name).inserted }
    }

    func projectTitle(_ project: Project) -> String {
        project.label.isEmpty ? project.name : project.label
    }

    var wording: TalkWording {
        TalkWording(projects: model?.projects ?? [], agents: agentChoices, tabs: tabs)
    }

    func projectTitle(_ name: String) -> String { wording.projectTitle(name) }

    var agentChoices: [AgentOption] { model?.agentLaunch.options ?? [] }

    func agentLabel(_ id: String) -> String { wording.agentLabel(id) }

    func models(of agent: String) -> [AgentModelOption] {
        agentChoices.first { $0.id == agent }?.models ?? []
    }

    func tabTitle(_ key: String) -> String { wording.tabTitle(key) }

    func stepLine(_ step: TalkStep) -> String { wording.stepLine(step) }

    /// Every service a step's project has, for its services menu.
    func services(of project: String) -> [String] {
        model?.projects.first { $0.name == project }?.allServices.map(\.name) ?? []
    }

    /// The line over Approve: what Approve will do when it isn't plain.
    var footnote: String { plan.map(wording.footnote) ?? "" }

    // MARK: changes

    func edit(_ part: Int?, _ change: (inout TalkPlan) -> Void) {
        guard var plan else { return }
        if let part {
            guard plan.parts.indices.contains(part) else { return }
            change(&plan.parts[part])
        } else {
            change(&plan)
        }
        self.plan = plan
    }

    func pickTab(_ key: String, part: Int?) {
        guard let tab = tabs.first(where: { $0.key == key }) else { return }
        edit(part) {
            $0.tab = key
            $0.project = tab.project
            $0.agent = tab.agent
        }
    }

    func pickAgent(_ id: String, part: Int?) {
        let agents = agentChoices
        edit(part) { $0.pickAgent(id, among: agents) }
    }

    func pickModel(_ value: String, part: Int?) {
        let agents = agentChoices
        edit(part) { $0.pickModel(value, among: agents) }
    }

    func removeStep(at index: Int, part: Int?) {
        edit(part) { plan in
            if plan.steps.indices.contains(index) { plan.steps.remove(at: index) }
        }
    }

    func moveStep(from: Int, to: Int, part: Int?) {
        edit(part) { plan in
            guard from != to, plan.steps.indices.contains(from), plan.steps.indices.contains(to) else { return }
            plan.steps.insert(plan.steps.remove(at: from), at: to)
        }
    }

    /// "+ Step": a start of every service in the first step's project.
    func addStep(part: Int?) {
        edit(part) { plan in
            guard let first = plan.steps.first else { return }
            plan.steps.append(TalkStep(verb: .start, project: first.project))
        }
    }

    /// Picking every service is the same as none: the step is for all of them.
    func toggleService(_ name: String, step index: Int, part: Int?) {
        edit(part) { plan in
            guard plan.steps.indices.contains(index) else { return }
            let all = services(of: plan.steps[index].project)
            var picked = plan.steps[index].services
            if let at = picked.firstIndex(of: name) { picked.remove(at: at) } else { picked.append(name) }
            plan.steps[index].services = picked.count == all.count ? [] : all.filter(picked.contains)
        }
    }

    func everyService(step index: Int, part: Int?) {
        edit(part) { plan in
            if plan.steps.indices.contains(index) { plan.steps[index].services = [] }
        }
    }
}
