import SwiftUI

/// Under a question card: "Remind me later", then when the reminder comes back
/// once it's set. Offered while the project's waits are heard about at all.
struct AgentRemindLater: View {
    @Environment(AppModel.self) private var model
    let read: AgentDialogRead
    let question: String
    @State private var failed = false

    private var id: String {
        RemindLater.identifier(serverId: model.activeRecord?.serverId, project: read.project, statusKey: read.key)
    }

    var body: some View {
        if let due = AgentReminders.shared.due[id], due > Date() {
            Label(RemindLater.confirmation(due), systemImage: "clock")
                .font(.footnote)
                .foregroundStyle(.secondary)
        } else if model.remindsAbout(read.project) {
            Menu {
                ForEach(RemindLater.allCases) { choice in
                    Button {
                        remind(choice)
                    } label: {
                        Label(choice.title, systemImage: choice.symbol)
                    }
                }
            } label: {
                Label("Remind me later", systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if failed {
                Text("Allow notifications for lpm Link in Settings to get reminders.")
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func remind(_ choice: RemindLater) {
        Task {
            let set = await model.remindLater(read, question: question, choice)
            failed = set == nil
            if set != nil { Haptics.tap() }
        }
    }
}
