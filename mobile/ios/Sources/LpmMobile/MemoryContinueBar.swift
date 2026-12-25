import SwiftUI

/// "Continue in …" under a memory session: opens an agent in a new tab that goes on
/// from it, the project's other agents behind the arrow.
struct MemoryContinueBar: View {
    @Environment(AppModel.self) private var model

    let project: String
    let session: MemorySession
    let onSpawned: (TerminalInfo) -> Void

    @State private var continuing: LaunchpadOption?
    @State private var gauntlet = ActionRunGauntlet()

    private var tabs: [LaunchpadTab]? { model.fixTabs(project) }
    /// Its tab is on its way: a second press would open a second one.
    private var starting: Bool { model.creatingTerminals.contains(project) }

    var body: some View {
        let options = tabs?.flatMap(\.options) ?? []
        let lead = MemoryContinue.lead(tabs ?? [], last: MemoryContinuePicks.shared.last(project),
                                       newTab: NewTabLastOption.load())
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                mainButton(lead)
                if options.count > 1 { others(options) }
            }
            if tabs != nil, lead == nil {
                Text("Install an agent on your Mac to continue this session")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
        .onAppear { model.agentLaunch.loadOptions() }
        .actionRunGauntlet($gauntlet) { action, values in
            if let continuing { run(continuing, action, values) }
        }
    }

    private func mainButton(_ lead: LaunchpadOption?) -> some View {
        Button { if let lead { start(lead) } } label: {
            Group {
                if starting {
                    HStack(spacing: 8) {
                        ProgressView()
                        Text("Starting…")
                    }
                } else {
                    Label(lead.map { "Continue in \($0.label)" } ?? "Continue", systemImage: "play.fill")
                        .lineLimit(1)
                }
            }
            .font(.headline)
            .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.borderedProminent)
        .disabled(lead == nil || starting)
    }

    private func others(_ options: [LaunchpadOption]) -> some View {
        Menu {
            ForEach(options) { option in
                Button("Continue in \(option.menuTitle)") { start(option) }
            }
        } label: {
            Image(systemName: "chevron.down")
                .font(.headline)
                .frame(width: 22, height: 34)
        }
        .menuStyle(.button)
        .buttonStyle(.bordered)
        .disabled(starting)
        .accessibilityLabel("Continue in another agent")
    }

    private func start(_ option: LaunchpadOption) {
        continuing = option
        if let action = option.action, gauntlet.begin(action) { return }
        run(option, option.action, [:])
    }

    private func run(_ option: LaunchpadOption, _ action: Action?, _ values: [String: String]) {
        MemoryContinuePicks.shared.remember(option, project: project)
        model.startFix(project, option: option, action: action, values: values,
                       prompt: MemoryContinue.prompt(agent: option.agent, session: session), onSpawn: onSpawned)
    }
}
