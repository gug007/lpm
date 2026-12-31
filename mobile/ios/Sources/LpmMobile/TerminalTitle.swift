import SwiftUI

/// A terminal screen's title: the tab's name, its project above with how long the
/// agent has been at it, and the uncommitted changes below. The connection's status
/// takes the top line whenever the Mac isn't connected. While the Mac has other
/// agents, a tap lists them all, the ones waiting on you first, and a swipe across
/// the title moves to the next or the previous one.
struct TerminalTitle: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    /// The bar's middle, in global coordinates.
    let axis: CGFloat?

    private var offline: Bool { !model.demoMode && !model.link.isReady }

    private var project: String { model.projectLabel(term.project) }

    private var agent: ProjectAgentRow? {
        model.agentRow(terminal: term.id, project: term.project).flatMap { $0.state == .idle ? nil : $0 }
    }

    var body: some View {
        let menu = model.hasOtherAgent(than: term.id, in: term.project) ? BarTitleMenu(
            items: AnyView(AgentSwitchMenu(term: term)),
            hint: "Lists your agents. Swipe up or down to switch to another.",
            step: step
        ) : nil
        BarTitle(name: term.label, project: term.project, stale: offline, axis: axis, menu: menu) {
            if offline {
                BarConnectionLine(line: model.link.statusLine)
            } else if let agent, let since = agent.since {
                TitleProjectLine(project: project) {
                    TerminalAgentLine(state: agent.state, since: since, until: agent.until, pause: agent.pause)
                }
            } else if model.tellWhen.isArmed(term.id), let run = model.tellWhen.run(in: term) {
                TitleProjectLine(project: project) { TerminalTellLine(run: run) }
            } else {
                TitleProjectLine(project: project)
            }
        }
    }

    private func step(by offset: Int) {
        guard let next = AgentSwitcher.step(model.agentSwitchGroups, from: term.id, project: term.project,
                                            by: offset) else { return }
        Haptics.tap()
        model.openSwitchedAgent(next)
    }
}

/// The agents under the title, a section per state, the tab on screen ticked. Built
/// here rather than by the title, so only an open menu lists them.
private struct AgentSwitchMenu: View {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo

    var body: some View {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        ForEach(model.agentSwitchGroups) { group in
            Section(group.title) {
                ForEach(group.agents) { agent in
                    let current = agent.isOn(project: term.project, terminal: term.id)
                    Button {
                        if !current { model.openSwitchedAgent(agent) }
                    } label: {
                        Label(agent.row.title, systemImage: current ? "checkmark" : symbol(agent.row))
                        Text(agent.detail(now: now))
                    }
                }
            }
        }
    }

    private func symbol(_ row: ProjectAgentRow) -> String {
        switch row.state {
        case .needsYou: return "bell"
        case .error: return "exclamationmark.circle"
        case .working: return "ellipsis"
        case .done: return "checkmark.circle"
        case .idle: return "circle"
        }
    }
}

/// The agent's state and how long it has been at it, in the state's color when it
/// wants a look.
private struct TerminalAgentLine: View {
    let state: AgentState
    let since: Int
    let until: Int?
    let pause: AgentPause?

    private var textColor: Color { state == .needsYou || state == .error ? state.tint : .secondary }

    var body: some View {
        HStack(spacing: 3) {
            if let pause {
                Text("\(AgentPause.label) · \(pause.shellsLabel)")
            } else {
                Text(state.label)
                ElapsedText(since: since, until: until, precise: true)
            }
        }
        .font(BarTitleLine.font)
        .foregroundStyle(textColor)
        .lineLimit(1)
    }
}
