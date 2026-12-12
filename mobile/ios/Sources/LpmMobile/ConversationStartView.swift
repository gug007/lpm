import SwiftUI

/// A chat with nothing in it yet (the desktop's ConversationStart): the project's
/// last few conversations, to pick one up instead, and its next to-dos, to start
/// this one with. Asked for only while it's shown.
struct ConversationStartView: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    /// Sends a prompt to the tab's agent; false when it couldn't go.
    let onSend: (String) -> Bool
    /// Puts a tab on screen: the one a conversation is open in, or was resumed into.
    let onOpenTerminal: ((TerminalInfo) -> Void)?

    private static let shownChats = 3

    private var project: Project? { model.projects.first { $0.name == source.project } }
    private var term: TerminalInfo? { model.terminals[source.project]?.first { $0.id == source.terminal } }

    private var readsChats: Bool {
        guard source.agent == nil, onOpenTerminal != nil, let project else { return false }
        return model.canResumeSessions(project)
    }

    private var recent: [AgentSession] {
        guard readsChats else { return [] }
        let rows = model.agentLaunch.sessions[source.project]?.rows ?? []
        return Array(rows.filter { $0.openIn != source.terminal && !$0.title.isEmpty }.prefix(Self.shownChats))
    }

    private var todos: [TodoItem] {
        guard source.agent == nil, model.todos.runsInTabs, term?.cli.isEmpty == false else { return [] }
        let waiting = TodoListing.waiting(model.todos.items, .project(source.project)).filter(\.nextOn.isEmpty)
        return Array(waiting.prefix(TodoListing.upNext))
    }

    var body: some View {
        let recent = recent
        let todos = todos
        Group {
            if recent.isEmpty && todos.isEmpty {
                ContentUnavailableView("No Conversation Yet", systemImage: "text.bubble",
                                       description: Text("What you ask and what the agent answers shows up here."))
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("No Conversation Yet")
                                .font(.title3.weight(.semibold))
                            Text("What you ask and what the agent answers shows up here.")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        if !recent.isEmpty { chats(recent) }
                        if !todos.isEmpty { todoChips(todos) }
                    }
                    .padding(16)
                    .frame(maxWidth: 680, alignment: .leading)
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .task(id: readsChats ? source.project : nil) {
            guard readsChats else { return }
            model.agentLaunch.loadSessions(source.project, search: "")
        }
    }

    private func chats(_ sessions: [AgentSession]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionTitle(text: "Continue a recent chat")
            VStack(spacing: 0) {
                ForEach(sessions) { session in
                    if session.id != sessions.first?.id { Divider().padding(.leading, 14) }
                    ResumeSessionRow(session: session) { open(session) }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                }
            }
            .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }

    private func todoChips(_ todos: [TodoItem]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionTitle(text: "Start from a to-do")
            FlowLayout(spacing: 8) {
                ForEach(todos) { todo in
                    Button { start(todo) } label: {
                        Text(todo.title)
                            .lineLimit(1)
                            .font(.subheadline)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(Color.primary.opacity(0.08), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Sends it to the agent")
                }
            }
        }
    }

    private func open(_ session: AgentSession) {
        guard let onOpenTerminal else { return }
        Haptics.tap()
        if let tab = model.openTab(for: session, project: source.project) {
            onOpenTerminal(tab)
        } else {
            model.resumeSession(session, project: source.project, onSpawn: onOpenTerminal)
        }
    }

    private func start(_ todo: TodoItem) {
        guard let term, onSend(todo.text) else { return }
        model.todos.run(todo, agent: term.cli, tab: term.id)
    }
}
