import SwiftUI

/// A new agent's plan: which project, which agent, when (once a time is said)
/// and what it's told.
struct TalkAgentRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    private var talk: TalkStore { model.talk }

    private func field(_ path: WritableKeyPath<TalkPlan, String>) -> Binding<String> {
        Binding(get: { plan[keyPath: path] }, set: { talk.plan?[keyPath: path] = $0 })
    }

    var body: some View {
        VStack(spacing: 0) {
            TalkPlanRow(icon: "plus.square.on.square", title: plan.placeTitle) {
                if plan.project.isEmpty {
                    Text("Which project?").foregroundStyle(.orange)
                } else {
                    Text(talk.projectTitle(plan.project))
                }
            } change: {
                Menu {
                    Picker("Project", selection: field(\.project)) {
                        ForEach(talk.projectChoices) { Text(talk.projectTitle($0)).tag($0.name) }
                    }
                } label: {
                    TalkPlanRowLabel(title: "Change")
                }
            }
            TalkPlanRow(icon: "sparkle", tint: providerMeta(plan.agent).color, title: "Start") {
                Text(plan.startLine(agent: talk.agentLabel(plan.agent)))
            } change: {
                Menu {
                    Picker("Agent", selection: field(\.agent)) {
                        ForEach(talk.agentChoices) { Text($0.label).tag($0.id) }
                    }
                } label: {
                    TalkPlanRowLabel(title: "Change")
                }
                .disabled(talk.agentChoices.isEmpty)
            }
            if plan.later {
                TalkWhenRow(plan: plan)
            }
            TalkPromptRow(prompt: plan.prompt)
        }
    }
}
