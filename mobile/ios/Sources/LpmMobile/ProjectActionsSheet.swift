import SwiftUI

/// Every project action as the desktop shows them: the header row and the footer
/// row, each with its zones framed among the buttons, and the menu-only list.
/// Picking one hands it back to the host, which runs it once the sheet is gone;
/// + adds an action and a long-press edits one.
struct ProjectActionsSheet: View {
    let project: Project
    let onPick: (Action) -> Void
    /// Run Now on a waiting action: run with the answers it was given.
    var onPickWith: ((Action, [String: String]) -> Void)? = nil
    @Environment(AppModel.self) private var model
    @State private var editor: ActionEditorContext?

    var body: some View {
        let rows = ActionRows(actions: project.actions, zones: project.zones)
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    if !project.actionErrors.isEmpty {
                        ActionErrorsNotice(errors: project.actionErrors)
                    }
                    section("Header", rows.header, compact: false)
                    section("Footer", rows.footer, compact: true)
                    section("Menu", rows.menu.map(ActionRowItem.action), compact: false)
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Color(.systemGroupedBackground))
            .configUndoBar(model)
            .navigationTitle("Actions")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        editor = .create
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("New Action")
                }
            }
        }
        .presentationDetents([.medium, .large])
        .sheet(item: $editor) { context in
            ActionEditorSheet(project: project, context: context).environment(model)
        }
    }

    @ViewBuilder
    private func section(_ title: String, _ items: [ActionRowItem], compact: Bool) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text(title)
                    .textCase(.uppercase)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                FlowLayout(spacing: 8) {
                    ForEach(items) { item in
                        switch item {
                        case .action(let action):
                            DesktopActionButton(action: action, project: project.name, compact: compact,
                                                onEdit: edit, onRunWith: onPickWith, onRun: onPick)
                        case .zone(let zone, let lists):
                            ActionZoneView(zone: zone, lists: lists, project: project.name, compact: compact,
                                           onEdit: edit, onRunWith: onPickWith, onRun: onPick)
                        }
                    }
                }
            }
        }
    }

    private func edit(_ action: Action) {
        editor = .edit(key: action.name)
    }
}
