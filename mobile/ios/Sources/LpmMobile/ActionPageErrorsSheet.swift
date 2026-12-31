import SwiftUI

/// What went wrong on a mini app's page, and agents to hand it to in a new tab:
/// all of it, or the one error that's open.
struct ActionPageErrorsSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String
    let title: String
    let action: String
    let list: ActionPageErrors
    let onClear: () -> Void
    /// Where the tab a fix opened goes; nil when nothing here can show it.
    let onSpawned: ((TerminalInfo) -> Void)?

    @State private var openKey: Int?

    var body: some View {
        let errors = list.worstFirst
        let only = errors.first { $0.id == openKey }
        let chosen = only.map { [$0] } ?? errors
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(spacing: 0) {
                        ForEach(errors) { error in
                            ActionPageErrorRow(error: error, open: error == only) {
                                openKey = error == only ? nil : error.id
                            }
                            .overlay(alignment: .top) {
                                if error != errors.first { PanelRowDivider() }
                            }
                        }
                    }
                    .panelBackground()
                    if list.more > 0 {
                        Text("and \(list.more.formatted()) more not listed")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, PanelRow.inset)
                    }
                    if let onSpawned, model.canLaunchAgents {
                        AutomationFixRows(
                            project: project,
                            detail: chosen.count == 1 ? "Opens a new tab with this error"
                                : "Opens a new tab with these errors",
                            prompt: { ActionPagePrompts.errors(title, action: action, chosen) },
                            onSpawned: onSpawned)
                    }
                }
                .padding(16)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Errors on this page")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Clear") {
                        onClear()
                        dismiss()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }.fontWeight(.semibold)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
