import SwiftUI

/// Under a crashed service's log: the CI sheet's Fix with … rows, each opening a
/// new tab whose agent is told how the service crashed, and Copy log.
struct ServiceCrashPanel: View {
    @Environment(AppModel.self) private var model
    let project: String
    let log: String
    let onFix: (LaunchpadOption) -> Void

    private var tabs: [LaunchpadTab]? { model.fixTabs(project) }

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            VStack(spacing: 0) {
                if model.canLaunchAgents {
                    CiFixRows(tabs: tabs, detail: "Opens a new tab with the crash", panel: true, onFix: onFix)
                }
                if !log.isEmpty {
                    PanelCopyRow(title: "Copy log", text: log).overlay(alignment: .top) {
                        if model.canLaunchAgents { PanelRowDivider() }
                    }
                }
            }
            .panelBackground()
            if model.canLaunchAgents {
                Text("The agent is told the command, the exit code and the errors in the log.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, PanelRow.inset)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 4)
        .padding(.bottom, 20)
        .onAppear { if model.canLaunchAgents { model.agentLaunch.loadOptions() } }
    }
}
