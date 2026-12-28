import WidgetKit

extension AgentWidgetMac {
    /// The waits on you, the longest first, as the widget lists them.
    var waiting: [String] {
        AgentWidgetStore.items([self]).filter { $0.row.state == .needsYou }
            .map { "\($0.row.project)/\($0.row.key)/\($0.row.since ?? 0)" }
    }
}

extension AgentWidgetAsk {
    /// A dialog the Mac read off a terminal, when one press answers it: not a form of
    /// several questions, a pick-many question, or an MCP server's form.
    init?(read: AgentDialogRead) {
        guard let dialog = read.dialog, dialog.tabs == nil, dialog.mcpForm == nil, dialog.submit == nil,
              !read.key.isEmpty, !dialog.options.contains(where: { $0.checked != nil }) else { return nil }
        let plain = dialog.options.filter { !$0.typed }
        guard !plain.isEmpty, plain.count <= Self.maxOptions else { return nil }
        let details = dialog.details.filter { !$0.isEmpty }
            + [AgentAskDetails.leftOut(dialog.more.count + dialog.folded)].compactMap { $0 }
        self.init(id: dialog.id, ts: read.ts, question: dialog.question, details: details.joined(separator: "\n"),
                  options: plain.map { Option(action: .pick, key: $0.key, label: $0.label) },
                  written: dialog.options.contains { $0.input || $0.amends })
    }
}

extension AppModel {
    /// How many waiting agents are read for one the widget can answer.
    private static let asksRead = 3

    /// What the agent on `terminal` asks, once the Mac has read it in the wait that began
    /// at `since`.
    func agentWidgetAsk(terminal: String?, key: String, since: Int?) -> AgentWidgetAsk? {
        guard let read = widgetRead(terminal, key, since), !agentDialogs.isAnswered(read) else { return nil }
        return AgentWidgetAsk(read: read)
    }

    private func widgetRead(_ terminal: String?, _ key: String, _ since: Int?) -> AgentDialogRead? {
        guard let terminal, let read = agentDialogs.read(terminal: terminal, key: key),
              since.map({ read.ts >= $0 }) ?? true else { return nil }
        return read
    }

    /// Has the Mac read what the agent on top of the large Agents widget asks, while one
    /// is on the Home Screen, or what each asks for a Watch with lpm Link, which lists them
    /// all. A CLI can draw its question a moment after it reports the wait, so a read
    /// without one is tried again a few times.
    func readAgentWidgetAsk(_ mac: AgentWidgetMac) async {
        guard agentDialogs.available else { return }
        let watch = !demoMode && WatchLink.hasWatch
        if !watch { guard await Self.showsLargeAgentWidget() else { return } }
        let waiting = AgentWidgetStore.items([mac]).map(\.row).filter { $0.state == .needsYou }
        for row in waiting.prefix(Self.asksRead) {
            guard let terminal = row.terminalId else { continue }
            for delay in [1, 2, 4, 8] {
                if widgetRead(terminal, row.key, row.since) != nil { break }
                client?.requestAgentDialog(project: row.project, terminalId: terminal)
                try? await Task.sleep(for: .seconds(delay))
                if Task.isCancelled { return }
            }
            if !watch, agentWidgetAsk(terminal: terminal, key: row.key, since: row.since) != nil { return }
        }
    }

    private static func showsLargeAgentWidget() async -> Bool {
        await withCheckedContinuation { done in
            WidgetCenter.shared.getCurrentConfigurations { result in
                let shown = (try? result.get()) ?? []
                done.resume(returning: shown.contains { $0.kind == AgentWidgetStore.kind && $0.family == .systemLarge })
            }
        }
    }
}
