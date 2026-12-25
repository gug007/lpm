import SwiftUI

/// The action an automation runs. An action belongs to one project, so while there
/// isn't one this asks for it first, and its actions take over from there.
struct AutomationActionRows: View {
    @Binding var action: String
    /// The project it runs in, as it's shown; nil while it has none or several.
    let projectLabel: String?
    /// What it can run in; empty when that is fixed.
    let projects: [Project]
    /// It already runs this action in several projects, which only the Mac can set.
    let shared: Bool
    /// The project's actions; nil while they can't be read.
    let actions: [Action]?
    /// The action picked that the project doesn't have.
    let missing: String?
    /// The automation as saved ran that action in this project.
    let ranIt: Bool
    let onProject: (String) -> Void

    var body: some View {
        if let projectLabel {
            if let actions { pick(actions, in: projectLabel) } else { unreadable(projectLabel) }
        } else if projects.isEmpty {
            LabeledContent("Action", value: action)
        } else {
            note(shared
                 ? "This automation runs “\(action)” in each of its projects. To run another action, pick the project it belongs to."
                 : "An action belongs to one project. Pick the project, then the action.")
            Picker("Project", selection: Binding(get: { "" }, set: { if !$0.isEmpty { onProject($0) } })) {
                Text("Choose a project").tag("")
                ForEach(projects) { Text($0.label).tag($0.name) }
            }
        }
    }

    @ViewBuilder private func pick(_ actions: [Action], in project: String) -> some View {
        let choices = choices(actions)
        if !choices.isEmpty {
            let picked = choices.contains { $0.name == action } ? action : ""
            Picker("Action", selection: Binding(get: { picked }, set: { if !$0.isEmpty { action = $0 } })) {
                if picked.isEmpty { Text("Select an action").tag("") }
                ForEach(choices) { a in
                    Text(a.emoji.isEmpty ? a.label : "\(a.emoji) \(a.label)").tag(a.name)
                }
            }
        }
        if let missing {
            note(ranIt
                 ? "This automation ran “\(missing)”, which \(project) doesn't have any more. "
                    + (choices.isEmpty ? "It has no other actions, so pick a command or AI prompt instead." : "Pick another action.")
                 : "\(project) doesn't have the action “\(missing)”. "
                    + (choices.isEmpty ? "It has no actions yet, so pick a command or AI prompt instead." : "Pick another action."),
                 warns: true)
        } else if choices.isEmpty {
            note("This project has no actions yet. Pick a command or AI prompt instead.")
        }
    }

    @ViewBuilder private func unreadable(_ project: String) -> some View {
        if !action.isEmpty { LabeledContent("Action", value: action) }
        note("\(project)'s actions can't be read right now.")
    }

    /// What it can run, and the split button it already runs, which isn't a choice here.
    private func choices(_ actions: [Action]) -> [Action] {
        let leaves = actions.flatMap(\.runnableLeaves).filter { $0.app == nil }
        guard !leaves.contains(where: { $0.name == action }),
              let picked = AutomationRunRules.find(action, in: actions) else { return leaves }
        return [picked] + leaves
    }

    private func note(_ text: String, warns: Bool = false) -> some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(warns ? AnyShapeStyle(.orange) : AnyShapeStyle(.secondary))
    }
}
