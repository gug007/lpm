import SwiftUI

extension AppModel {
    /// Whether a running to-do's agent stopped to ask something.
    func todoNeedsYou(_ todo: TodoItem) -> Bool {
        guard todo.status == .running, let at = todo.tabRef else { return false }
        return projects.first { $0.name == at.project }?.statusEntries.contains {
            $0.paneID == at.tab && AgentState.of($0.value) == .needsYou
        } ?? false
    }
}

/// An opened to-do whose agent waits for an answer: who, what to do, and the way there.
/// The desktop's TodoRunningCard.
struct TodoNeedsYouSection: View {
    let agent: String
    let onOpenTab: () -> Void

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 4) {
                Label("\(agent) needs you", systemImage: "bell.fill")
                    .font(.headline)
                    .foregroundStyle(AgentState.needsYou.tint)
                Text("It stopped to ask you something. Answer in its tab and it carries on.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            Button("Open Tab", action: onOpenTab)
        }
    }
}
