import SwiftUI

/// What the agent may do, and the way out when the one picked can't be held to it.
struct AutomationAccessRows: View {
    @Binding var access: String
    /// The agent that would run read only with full access anyway.
    let ignoredBy: String?

    /// What each choice means, under the section that offers them.
    static let lines = """
        Full access: Edits files and runs commands on its own, with nobody there to approve.
        Read only: Reads the project and reports back. It can't remember earlier runs, or change \
        files unless the agent's own settings allow it.
        """

    var body: some View {
        Picker("Access", selection: $access) {
            Text("Full access").tag("full")
            Text("Read only").tag("read")
        }
        if let ignoredBy {
            let agent = AutomationRunRules.agentLabel(ignoredBy)
            Text("\(agent) always runs with full access, so it can't run read only.")
                .font(.footnote)
                .foregroundStyle(.orange)
            Button("Use Full access") { access = "full" }
        }
    }
}
