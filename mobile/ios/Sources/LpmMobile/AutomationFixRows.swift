import SwiftUI

/// Under a failed command's output, or what went wrong with a mini app's page: the CI
/// sheet's Fix with … rows, each opening a new tab whose agent is told `prompt`.
struct AutomationFixRows: View {
    @Environment(AppModel.self) private var model
    let project: String
    /// What a row opens, said under it when it's the only way to fix.
    var detail = "Opens a new tab with what it printed"
    let prompt: () -> String
    let onSpawned: (TerminalInfo) -> Void

    @State private var fixing: LaunchpadOption?
    @State private var gauntlet = ActionRunGauntlet()

    /// Its tab is on its way: a second press would open a second one.
    private var starting: Bool { model.creatingTerminals.contains(project) }

    var body: some View {
        VStack(spacing: 0) {
            CiFixRows(tabs: model.fixTabs(project), detail: detail,
                      panel: true, onFix: fix)
        }
        .panelBackground()
        .disabled(starting)
        .onAppear { model.agentLaunch.loadOptions() }
        .actionRunGauntlet($gauntlet) { action, values in
            if let fixing { run(fixing, action, values) }
        }
    }

    private func fix(_ option: LaunchpadOption) {
        fixing = option
        if let action = option.action, gauntlet.begin(action) { return }
        run(option, option.action, [:])
    }

    private func run(_ option: LaunchpadOption, _ action: Action?, _ values: [String: String]) {
        model.startFix(project, option: option, action: action, values: values, prompt: prompt(), onSpawn: onSpawned)
    }
}
