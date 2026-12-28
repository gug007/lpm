import SwiftUI

/// Over a tab's chat, on a Mac that reads its agent's own agents: the list of the
/// ones sent off pinned at the bottom, and the own chat of the one open.
struct ConversationAgentsLayer: ViewModifier {
    @Environment(AppModel.self) private var model
    @Environment(\.trayRoom) private var trayRoom
    let source: AnswerSource
    let items: [ConversationItem]
    let live: Bool
    /// The tab's agent itself is at work, so main's line says on what.
    let busy: Bool
    /// It waits for an answer, to its own question or an agent's.
    let asking: Bool
    let surface: Color
    let onOpenPath: (String) -> Void
    let onCompose: (String) -> Void
    @State private var tray = ConversationTrayCache()

    private var shows: Bool {
        model.conversations.showsAgents && model.conversationProvider(source) != "codex"
    }

    func body(content: Content) -> some View {
        let shows = shows
        let agents = shows ? tray.read(items, live: live, busy: busy, asking: asking) : []
        let opened = shows ? open(agents) : nil
        content
            .overlay {
                if let opened {
                    ConversationAgentChat(source: AnswerSource(terminal: source.terminal, project: source.project,
                                                               agent: opened.id),
                                          agent: opened, main: providerMeta(model.conversationProvider(source)).short,
                                          surface: surface, onOpenPath: onOpenPath,
                                          onCompose: onCompose, onBack: { openAgent(nil) })
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if !agents.isEmpty {
                    AskDockLayout(most: trayRoom ?? .infinity) {
                        ScrollView {
                            ConversationTray(agents: agents, open: opened?.id,
                                             folded: model.conversations.foldedTrays.contains(source.terminal),
                                             // The chat's own line says it while Claude works.
                                             mainStep: busy && opened == nil ? nil : tray.mainStep,
                                             onOpen: { openAgent($0 == opened?.id ? nil : $0) },
                                             onMain: { openAgent(nil) },
                                             onFold: { model.conversations.foldTray(source.terminal, $0) })
                        }
                        .scrollBounceBehavior(.basedOnSize)
                    }
                    .background(surface)
                    .background {
                        GeometryReader { Color.clear.preference(key: ConversationTrayHeight.self, value: $0.size.height) }
                    }
                }
            }
            // The composer reads the agent open from the store: its name and whether
            // a message can still reach it. One whose call is gone closes.
            .onChange(of: opened.map(OpenAgent.init)) { _, now in
                model.conversations.openAgent(source.terminal, now)
            }
            .environment(\.openConversationAgent,
                         shows ? OpenConversationAgent(terminal: source.terminal, open: openAgent) : nil)
            .environment(\.listedConversationAgents, shows ? tray.listed : [])
    }

    private func openAgent(_ id: String?) {
        let items = model.conversations.list(source.terminal).items
        let agent = id.flatMap { ConversationAgentsTray.find(items, $0, live: live) }
        if agent?.tool.agent?.hasChat == false { return }
        model.conversations.openAgent(source.terminal, agent.map(OpenAgent.init))
    }

    /// The agent whose own chat shows, out or not.
    private func open(_ agents: [TrayAgent]) -> TrayAgent? {
        guard let id = model.conversations.openAgents[source.terminal]?.id else { return nil }
        return agents.first { $0.id == id } ?? ConversationAgentsTray.find(items, id, live: live)
    }
}

/// How much of the chat the list of agents takes, for a question under it.
struct ConversationTrayHeight: PreferenceKey {
    static let defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = max(value, nextValue()) }
}

/// The list over the composer and what main is at, worked out again only when the
/// entries or the tab's state change: the chat is drawn again for other tabs' frames too.
private final class ConversationTrayCache {
    private var items: [ConversationItem]?
    private var live = false
    private var busy = false
    private var asking = false
    private var agents: [TrayAgent] = []
    /// The same agents, by call.
    private(set) var listed: Set<String> = []
    private(set) var mainStep = ""

    func read(_ items: [ConversationItem], live: Bool, busy: Bool, asking: Bool) -> [TrayAgent] {
        // An unchanged list is the same array, which compares at once.
        if let made = self.items, made == items, live == self.live, busy == self.busy,
           asking == self.asking { return agents }
        agents = ConversationAgentsTray.agents(items, live: live)
        listed = Set(agents.map(\.id))
        let doing = WorkingActivity.of(items).map { [$0.verb, $0.subject].filter { !$0.isEmpty }.joined(separator: " ") }
        mainStep = agents.isEmpty ? "" : ConversationAgentsTray.mainStep(agents, busy: busy, asking: asking, activity: doing)
        self.items = items
        self.live = live
        self.busy = busy
        self.asking = asking
        return agents
    }
}
