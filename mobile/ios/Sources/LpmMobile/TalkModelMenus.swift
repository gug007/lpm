import SwiftUI

/// A new agent's model and effort level, for an agent that offers models; ""
/// is the agent's default.
struct TalkModelMenus: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan
    let part: Int?

    private var talk: TalkStore { model.talk }

    var body: some View {
        let models = talk.models(of: plan.agent)
        if !models.isEmpty {
            let efforts = models.first { $0.value == plan.model }?.efforts ?? []
            HStack(spacing: 14) {
                Menu {
                    Picker("Model", selection: Binding(get: { plan.model }, set: { talk.pickModel($0, part: part) })) {
                        ForEach(models) { Text($0.label).tag($0.value) }
                    }
                } label: {
                    menuLabel(plan.model.isEmpty ? "Default model"
                              : models.first { $0.value == plan.model }?.label ?? plan.model)
                }
                if !efforts.isEmpty {
                    Menu {
                        Picker("Effort", selection: Binding(get: { plan.effort }, set: { effort in
                            talk.edit(part) { $0.effort = effort }
                        })) {
                            ForEach(efforts) { Text($0.label).tag($0.value) }
                        }
                    } label: {
                        menuLabel(plan.effort.isEmpty ? "Default effort"
                                  : efforts.first { $0.value == plan.effort }?.label ?? plan.effort)
                    }
                }
            }
            .font(.subheadline)
        }
    }

    private func menuLabel(_ title: String) -> some View {
        HStack(spacing: 3) {
            Text(title)
            Image(systemName: "chevron.up.chevron.down")
                .imageScale(.small)
                .accessibilityHidden(true)
        }
        .frame(minHeight: 30)
        .contentShape(Rectangle())
    }
}
