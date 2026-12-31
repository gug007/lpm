import SwiftUI

/// Services and actions, a row each in the order they run. A service step
/// switches between start, stop and restart and picks its services; any step
/// moves or goes, and another can be added.
struct TalkStepRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan
    let part: Int?

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(spacing: 0) {
                ForEach(Array(plan.steps.enumerated()), id: \.offset) { index, step in
                    TalkPlanRow(icon: step.verb.icon, title: step.verb.title,
                                connects: index < plan.steps.count - 1) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(talk.stepLine(step))
                            TalkStepCommand(step: step)
                        }
                    } change: {
                        Menu {
                            menu(step, at: index)
                        } label: {
                            TalkPlanRowLabel(title: "Change")
                        }
                    }
                }
            }
            if !plan.steps.isEmpty {
                Button {
                    talk.addStep(part: part)
                } label: {
                    Label("Step", systemImage: "plus")
                        .font(.subheadline)
                        .frame(minHeight: 32)
                }
                .padding(.leading, 48)
                .accessibilityLabel("Add a step")
            }
        }
    }

    @ViewBuilder private func menu(_ step: TalkStep, at index: Int) -> some View {
        if step.verb != .action {
            Picker("Step", selection: Binding(
                get: { step.verb },
                set: { verb in talk.edit(part) { if $0.steps.indices.contains(index) { $0.steps[index].verb = verb } } }
            )) {
                ForEach(TalkVerb.serviceVerbs, id: \.self) { Text($0.title).tag($0) }
            }
            let services = talk.services(of: step.project)
            if services.count > 1 {
                Menu {
                    Button {
                        talk.everyService(step: index, part: part)
                    } label: {
                        checked("Every service", on: step.services.isEmpty)
                    }
                    ForEach(services, id: \.self) { name in
                        Button {
                            talk.toggleService(name, step: index, part: part)
                        } label: {
                            checked(name, on: step.services.contains(name))
                        }
                        .menuActionDismissBehavior(.disabled)
                    }
                } label: {
                    Text("Services")
                    Text(step.services.isEmpty ? "every service" : step.services.joined(separator: ", "))
                }
            }
        }
        if plan.steps.count > 1 {
            Button("Move up", systemImage: "arrow.up") { talk.moveStep(from: index, to: index - 1, part: part) }
                .disabled(index == 0)
            Button("Move down", systemImage: "arrow.down") { talk.moveStep(from: index, to: index + 1, part: part) }
                .disabled(index == plan.steps.count - 1)
        }
        Button("Remove", role: .destructive) { talk.removeStep(at: index, part: part) }
    }

    @ViewBuilder private func checked(_ title: String, on: Bool) -> some View {
        if on {
            Label(title, systemImage: "checkmark")
        } else {
            Text(title)
        }
    }
}

/// Under an action's name, what approving it does: the command it runs, on one
/// line, or that it opens a page.
struct TalkStepCommand: View {
    let step: TalkStep

    private var command: String {
        step.cmd.split(whereSeparator: \.isNewline).joined(separator: " ")
    }

    var body: some View {
        if step.opensPage {
            Text("Opens a page")
                .font(.footnote)
                .foregroundStyle(.secondary)
        } else if !command.isEmpty {
            Text(command)
                .font(.footnote.monospaced())
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .truncationMode(.tail)
        }
    }
}
