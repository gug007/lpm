import SwiftUI

/// A message for an agent already open on the Mac: which tab gets it, when, and
/// what it says.
struct TalkSendRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan
    let part: Int?

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(spacing: 0) {
            TalkPlanRow(icon: "terminal", title: "Send to") {
                Text(talk.tabTitle(plan.tab))
                    .foregroundStyle(plan.tab.isEmpty ? .orange : .primary)
            } change: {
                Menu {
                    Picker("Agent", selection: Binding(get: { plan.tab }, set: { talk.pickTab($0, part: part) })) {
                        ForEach(talk.tabs) { Text(talk.tabTitle($0.key)).tag($0.key) }
                    }
                } label: {
                    TalkPlanRowLabel(title: "Change")
                }
                .disabled(talk.tabs.isEmpty)
            }
            TalkWhenRow(plan: plan, part: part)
            TalkPromptRow(prompt: plan.prompt, part: part)
        }
    }
}
