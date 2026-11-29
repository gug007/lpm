import SwiftUI

/// When a plan runs: what the menu says, and once a time is set, the picker for
/// it. A daily or weekday plan picks its clock alone.
struct TalkWhenRow: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    private var talk: TalkStore { model.talk }

    var body: some View {
        TalkPlanRow(icon: "clock", title: "When") {
            VStack(alignment: .leading, spacing: 6) {
                Text(plan.whenText())
                if plan.when == .at {
                    DatePicker(
                        "Time",
                        selection: Binding(get: { plan.atDate }, set: { talk.plan?.atDate = $0 }),
                        displayedComponents: plan.whenTakesDate ? [.date, .hourAndMinute] : [.hourAndMinute]
                    )
                    .labelsHidden()
                    .datePickerStyle(.compact)
                }
            }
        } change: {
            Menu {
                Picker("When", selection: Binding(get: { plan.whenChoice }, set: { talk.plan?.pickWhen($0) })) {
                    ForEach(TalkWhenChoice.choices(for: plan.kind)) { Text($0.title(for: plan.kind)).tag($0) }
                }
            } label: {
                TalkPlanRowLabel(title: "Change")
            }
        }
    }
}
