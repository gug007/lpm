import SwiftUI

/// Why an automation that works in a copy has stopped: the last run's copy is still
/// there. Under it, the ways to look that copy over and to let it go.
struct AutomationHoldSection: View {
    @Environment(AppModel.self) private var model
    let hold: AutomationCopyHold
    let onOpen: (String) -> Void
    @State private var removing: [Project] = []

    private var copy: Project? { model.projects.first { $0.name == hold.copy } }

    var body: some View {
        Section {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Image(systemName: "clock")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.orange)
                    .accessibilityHidden(true)
                (Text("\(automationHoldSince(hold.since)).").fontWeight(.semibold) + Text(" ")
                    + Text(automationHoldText(copy == nil ? hold.copyName : model.projectLabel(hold.copy),
                                              removing: copy == nil && model.removedHere[hold.copy] != nil))
                    .foregroundColor(.secondary))
                    .font(.subheadline)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let copy {
                Button {
                    onOpen(copy.name)
                } label: {
                    HStack {
                        Text("Open Copy").foregroundStyle(.primary)
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                }
                Button("Remove Copy…", role: .destructive) { removing = [copy] }
                    .modifier(RemoveCopiesQuestion(removing: $removing) { $0.forEach(model.removeProject) })
            }
        }
    }
}
