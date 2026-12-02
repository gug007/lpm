import SwiftUI

/// An agent tab as a conversation instead of a terminal: what was asked, what the
/// agent said, and a line for each thing it did. It covers the terminal, which stays
/// live underneath, so the composer below goes on sending to the same tab.
struct AgentConversationView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var systemScheme
    @AppStorage(AppearanceMode.conversationKey) private var appearance = AppearanceMode.system
    let source: AnswerSource
    /// The terminal's, behind a dark conversation.
    let background: Color
    let onOpenPath: (String) -> Void
    /// Puts text in the tab's composer: a quote to answer, a prompt to send again.
    let onCompose: (String) -> Void
    /// Shows the terminal, for what can only be answered there.
    let onShowTerminal: () -> Void
    /// The end of the list is on screen.
    @State private var seesEnd = false

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var scheme: ColorScheme { appearance.colorScheme ?? systemScheme }

    var body: some View {
        let list = model.conversations.list(source.terminal)
        let agent = model.agentRow(terminal: source.terminal, project: source.project)
        // The agent is still at it, so a call without its result is one going on now.
        let live = agent?.state == .working || agent?.state == .needsYou
        let rows = ConversationRow.rows(list.items, live: live)
        // What came in since the reader last looked starts under a divider.
        let firstNew = model.conversations.seen.firstNew(source.terminal, in: list.items)
        let newRow = firstNew.flatMap { id in rows.first { $0.items.contains { $0.id == id } }?.id }
        let actions = ConversationRowActions(source: source, links: ConversationFileLinks(list.items),
                                             onOpenPath: onOpenPath, onCompose: onCompose)
        // The question on screen for a waiting agent: the list ends on it.
        let question = agent.flatMap { model.agentDialogs.read(terminal: source.terminal, key: $0.id)?.dialog?.id }
        ScrollViewReader { proxy in
            FollowingScrollView(follow: Follow(list: list, agent: agent, question: question),
                                returnToEnd: !list.sending.isEmpty, entries: list.items.map(\.id), start: newRow,
                                onSeesEnd: { seesEnd = $0 }) {
                VStack(alignment: .leading, spacing: 14) {
                    LazyVStack(alignment: .leading, spacing: 14) {
                        if list.more { earlier(list, above: rows.first?.id, proxy) }
                        ForEach(rows) { row in
                            VStack(alignment: .leading, spacing: 14) {
                                if row.id == newRow { ConversationNewDivider() }
                                ConversationRowView(row: row, live: live, actions: actions)
                            }
                            .id(row.id)
                        }
                    }
                    ForEach(list.sending) { prompt in
                        ConversationPendingPrompt(text: prompt.text, queued: agent?.state == .working)
                    }
                    ConversationStatus(source: source, agent: agent, onShowTerminal: onShowTerminal)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 14)
                // A line a reader takes in at once, on an iPad or a phone on its side.
                .frame(maxWidth: 680)
                .frame(maxWidth: .infinity)
            }
        }
        .overlay { placeholder(list) }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(scheme == .dark ? background : Color(.systemBackground))
        .environment(\.colorScheme, scheme)
        .onAppear { model.conversations.seen.begin(source.terminal) }
        .onDisappear { model.conversations.seen.end(source.terminal) }
        // Once it's been on screen a moment: passing by on the way to where the screen
        // opens isn't reading it.
        .task(id: seesEnd ? list.items.last?.id : nil) {
            guard seesEnd, let last = list.items.last?.id else { return }
            try? await Task.sleep(for: .milliseconds(600))
            guard !Task.isCancelled else { return }
            model.conversations.seen.mark(source.terminal, last)
        }
        // Again once the link is back: the Mac forgets a dropped connection's watch.
        .task(id: "\(source.terminal)|\(ready)") {
            guard ready else { return }
            await model.conversations.follow(source)
        }
    }

    private func earlier(_ list: ConversationList, above first: ConversationRow.ID?,
                         _ proxy: ScrollViewProxy) -> some View {
        Button {
            Task {
                await model.conversations.loadEarlier(source)
                // What was at the top stays there, with the older entries above it.
                if let first { proxy.scrollTo(first, anchor: .top) }
            }
        } label: {
            HStack(spacing: 8) {
                if list.loadingEarlier { ProgressView().controlSize(.small) }
                Text("Show Earlier")
            }
            .font(.footnote.weight(.semibold))
            .frame(maxWidth: .infinity, minHeight: 32)
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.capsule)
        .tint(.primary)
        .disabled(list.loadingEarlier || !ready)
    }

    @ViewBuilder
    private func placeholder(_ list: ConversationList) -> some View {
        if list.items.isEmpty, list.sending.isEmpty {
            if let error = list.error {
                ContentUnavailableView("Couldn't Load the Conversation", systemImage: "exclamationmark.triangle",
                                       description: Text(error))
            } else if list.loaded {
                ContentUnavailableView("No Conversation Yet", systemImage: "text.bubble",
                                       description: Text("What you ask and what the agent answers shows up here."))
            } else if ready {
                ProgressView()
            }
        }
    }

    /// What, landing, takes the reader to the end while they're at it.
    private struct Follow: Equatable {
        let last: ConversationItem?
        let count: Int
        let sending: Int
        let state: AgentState?
        let question: String?

        init(list: ConversationList, agent: ProjectAgentRow?, question: String?) {
            last = list.items.last
            count = list.items.count
            sending = list.sending.count
            state = agent?.state
            self.question = question
        }
    }
}

/// How the turn stands, at the end of the list: at work, or waiting on an answer —
/// with the question to answer here when the Mac can read it.
private struct ConversationStatus: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let agent: ProjectAgentRow?
    let onShowTerminal: () -> Void

    var body: some View {
        if let agent {
            switch agent.state {
            case .working: working(agent)
            case .needsYou: needsYou(agent)
            case .error, .done, .idle: EmptyView()
            }
        }
    }

    private func working(_ agent: ProjectAgentRow) -> some View {
        HStack(spacing: 6) {
            if let pause = agent.pause {
                Text("\(AgentPause.label) · \(pause.shellsLabel)").agentTone(agent)
            } else {
                Text(AgentState.working.label).agentTone(agent)
                if let since = agent.since {
                    ElapsedText(since: since, until: agent.until).foregroundStyle(.secondary)
                }
            }
        }
        .font(.subheadline.weight(.medium))
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func needsYou(_ agent: ProjectAgentRow) -> some View {
        Group {
            if let read = model.agentDialogs.read(terminal: source.terminal, key: agent.id), let dialog = read.dialog {
                AgentAskCard(read: read, dialog: dialog, open: onShowTerminal)
            } else {
                HStack(spacing: 8) {
                    Image(systemName: "bell.fill")
                    Text(AgentState.needsYou.label)
                    Spacer(minLength: 8)
                    Button("Show Terminal", action: onShowTerminal)
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                }
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.orange)
                .tint(.orange)
            }
        }
        .task(id: "\(agent.id)|\(agent.since ?? 0)") {
            await model.agentDialogs.follow(project: source.project, terminal: source.terminal, key: agent.id)
        }
    }
}
