import SwiftUI

/// An agent's row carrying, while the agent waits, the question it waits on, once the
/// Mac has read one off its terminal, to answer from here: in the projects list and
/// among its project's tabs. A form an MCP server opened is answered in the tab.
struct WaitingAgentRow<Row: View>: View {
    @Environment(AppModel.self) private var model
    let project: String
    let agent: ProjectAgentRow?
    /// The card's distance from the row's sides.
    let sides: CGFloat
    /// Opens the agent's tab.
    let open: () -> Void
    @ViewBuilder let row: Row

    var body: some View {
        if let agent, let terminal = model.askableTerminal(agent) {
            VStack(spacing: 0) {
                row
                if let read = model.agentDialogs.read(terminal: terminal, key: agent.id), let dialog = read.dialog,
                   dialog.mcpForm == nil {
                    AgentAskCard(read: read, dialog: dialog, agent: providerMeta(agent.provider).short, open: open)
                        .environment(\.askRoom, AskCardLayout.listRoom)
                        .padding(.horizontal, sides)
                        .padding(.bottom, 10)
                }
            }
            .task(id: "\(agent.id)|\(agent.since ?? 0)") {
                await model.agentDialogs.follow(project: project, terminal: terminal, key: agent.id)
            }
        } else {
            row
        }
    }
}

extension AppModel {
    /// The terminal of an agent that waits on you, whose dialog this Mac can read.
    func askableTerminal(_ agent: ProjectAgentRow) -> String? {
        agent.state == .needsYou && agentDialogs.available ? agent.terminalId : nil
    }
}
