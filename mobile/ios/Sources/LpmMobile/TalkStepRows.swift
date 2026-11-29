import SwiftUI

/// Services and actions, a row each in the order they run. A service step
/// switches between start, stop and restart; any step can be dropped.
struct TalkStepRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(plan.steps.enumerated()), id: \.offset) { index, step in
                TalkPlanRow(icon: step.verb.icon, title: step.verb.title,
                            connects: index < plan.steps.count - 1) {
                    Text(talk.stepLine(step))
                } change: {
                    Menu {
                        if step.verb != .action {
                            Picker("Step", selection: Binding(
                                get: { step.verb },
                                set: { verb in talk.plan?.steps[index].verb = verb }
                            )) {
                                ForEach(TalkVerb.serviceVerbs, id: \.self) { Text($0.title).tag($0) }
                            }
                        }
                        Button("Remove", role: .destructive) { talk.removeStep(at: index) }
                    } label: {
                        TalkPlanRowLabel(title: "Change")
                    }
                }
            }
        }
    }
}
