import SwiftUI
import UIKit

/// /status sent from the chat: what Claude Code's own panel says, read off the
/// tab's terminal on the Mac and shown here. The desktop's ConversationStatus.tsx.
struct ConversationStatusSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let source: AnswerSource
    @State private var reply: AgentStatusReply?

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("Claude Code Status")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }
                    }
                    ToolbarItemGroup(placement: .bottomBar) {
                        if case .read(let groups) = reply {
                            Button("Copy") {
                                Haptics.tap()
                                UIPasteboard.general.string = AgentStatusGroup.text(groups)
                            }
                        }
                        Spacer()
                        Button("Refresh") { Task { await read() } }
                            .disabled(reply == nil)
                    }
                }
        }
        .task { await read() }
    }

    @ViewBuilder private var content: some View {
        switch reply {
        case nil:
            ProgressView("Asking Claude…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let error):
            ContentUnavailableView("Couldn't Read the Status", systemImage: "exclamationmark.triangle",
                                   description: Text(error))
        case .read(let groups):
            List {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    Section(group.title ?? "") {
                        ForEach(Array(group.rows.enumerated()), id: \.offset) { _, row in
                            if row.label.isEmpty {
                                Text(row.value)
                            } else {
                                LabeledContent(row.label) {
                                    Text(row.value).multilineTextAlignment(.trailing)
                                }
                            }
                        }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .textSelection(.enabled)
        }
    }

    private func read() async {
        reply = nil
        reply = await model.readStatus(project: source.project, terminal: source.terminal)
    }
}
