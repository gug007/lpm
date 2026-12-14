import SwiftUI

/// A new agent's plan: which project (a tap on one the sentence could mean),
/// the copy's name, which agent on which model, when (once a time is said) and
/// what it's told.
struct TalkAgentRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan
    let part: Int?
    let candidates: [String]

    private var talk: TalkStore { model.talk }
    private var offering: Bool { plan.project.isEmpty && !candidates.isEmpty }

    var body: some View {
        VStack(spacing: 0) {
            TalkPlanRow(icon: "plus.square.on.square", title: plan.placeTitle) {
                if plan.project.isEmpty {
                    Text("Which project?").foregroundStyle(.orange)
                    if offering { TalkCandidates(candidates: candidates, part: part) }
                } else {
                    Text(talk.projectTitle(plan.project))
                }
            } change: {
                if !offering {
                    TalkProjectMenu(project: plan.project, candidates: candidates, part: part) {
                        TalkPlanRowLabel(title: "Change")
                    }
                }
            }
            if plan.place != .here {
                TalkPlanRow(icon: "tag", title: "Name") {
                    TextField("Empty uses the default name", text: Binding(get: { plan.label }, set: { label in
                        talk.edit(part) { $0.label = label }
                    }))
                    .submitLabel(.done)
                } change: {
                    EmptyView()
                }
            }
            TalkPlanRow(icon: "sparkle", tint: providerMeta(plan.agent).color, title: "Start") {
                Text(plan.startLine(agent: talk.agentLabel(plan.agent)))
                TalkModelMenus(plan: plan, part: part)
            } change: {
                Menu {
                    Picker("Agent", selection: Binding(get: { plan.agent }, set: { talk.pickAgent($0, part: part) })) {
                        ForEach(talk.agentChoices) { Text($0.label).tag($0.id) }
                    }
                } label: {
                    TalkPlanRowLabel(title: "Change")
                }
                .disabled(talk.agentChoices.isEmpty)
            }
            if plan.later {
                TalkWhenRow(plan: plan, part: part)
            }
            TalkPromptRow(prompt: plan.prompt, part: part)
        }
    }
}
