import SwiftUI

/// Whether agents may start the skill themselves, or only its name does. The
/// desktop's CommandAgentUseSwitch.
struct CommandAgentUseSection: View {
    @Binding var draft: LpmCommandDraft

    private var described: Bool { !draft.description.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var asks: [String] { LpmCommandRules.variables(draft.body).asks }

    var body: some View {
        Section {
            Toggle("Agents can use it on their own", isOn: $draft.agentsCanUse)
        } footer: {
            VStack(alignment: .leading, spacing: 6) {
                if draft.agentsCanUse {
                    Text("On: they use it when a task fits its description.")
                    if !described {
                        Text("Agents choose by the description, so say what the skill is for.")
                            .foregroundStyle(.orange)
                    }
                    if !asks.isEmpty {
                        Text("When an agent uses it on its own, it fills in \(McpWords.and(asks)) itself.")
                    }
                } else {
                    Text("Off: it runs only when you type /\(draft.name.isEmpty ? "name" : draft.name).")
                }
            }
        }
    }
}
