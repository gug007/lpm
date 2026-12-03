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
    /// Continue the session in a new tab, or a copy of the project; nil where it can't fork.
    var onFork: (() -> Void)? = nil
    var onForkCopy: (() -> Void)? = nil
    /// The end of the list is on screen.
    @State private var seesEnd = false
    /// The first entry the last time what came before it was asked for ahead of the reader.
    @State private var askedBefore: String?
    /// The finished turns' work rows opened, by row.
    @State private var opened: Set<String> = []
    @State private var cache = ConversationShownCache()

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var scheme: ColorScheme { appearance.colorScheme ?? systemScheme }

    var body: some View {
        let list = model.conversations.list(source.terminal)
        let agent = model.agentRow(terminal: source.terminal, project: source.project)
        // The agent is still at it, so a call without its result is one going on now.
        let live = agent?.state == .working || agent?.state == .needsYou
        // What came in since the reader last looked starts under a divider.
        let firstNew = model.conversations.seen.firstNew(source.terminal, in: list.items)
        let shown = cache.shown(list.items, live: live, firstNew: firstNew)
        let newRow = shown.newRow
        let actions = ConversationRowActions(source: source, links: shown.links,
                                             onOpenPath: onOpenPath, onCompose: onCompose,
                                             onFork: onFork, onForkCopy: onForkCopy, opened: $opened)
        // The question on screen for a waiting agent: the list ends on it.
        let dialog = agent.flatMap { model.agentDialogs.read(terminal: source.terminal, key: $0.id)?.dialog }
        let question = dialog?.id
        let note: JumpNote? = agent?.state == .needsYou
            ? .needsYou(question: dialog.flatMap { $0.question.isEmpty ? nil : $0.question })
            : shown.newest.map { .newest($0) }
        // Grey lines where the answer will land, from the moment a prompt goes in until
        // the agent writes something back.
        let awaiting = agent?.pause == nil
            && (list.sending.contains { !$0.queued }
                || (list.loaded && list.sending.isEmpty && agent?.state == .working
                    && (list.items.last?.isPrompt ?? true)))
        FollowingScrollView(follow: Follow(list: list, agent: agent, question: question),
                            returnToEnd: !list.sending.isEmpty, entries: shown.entries, note: note,
                            start: newRow, onSeesEnd: { seesEnd = $0 }, onNearStart: loadEarlierAhead) {
            VStack(alignment: .leading, spacing: 14) {
                LazyVStack(alignment: .leading, spacing: 14) {
                    if list.more { earlier(list) }
                    ForEach(shown.rows) { row in
                        VStack(alignment: .leading, spacing: 14) {
                            if row.id == newRow { ConversationNewDivider() }
                            ConversationRowView(row: row, live: live, open: opened.contains(row.id), actions: actions)
                                .equatable()
                        }
                        .id(row.id)
                    }
                }
                if let plan = shown.plan { ConversationPlanCard(todos: plan) }
                ForEach(list.sending) { prompt in
                    ConversationPendingPrompt(text: prompt.text, queued: prompt.queued)
                }
                if awaiting { ConversationAwaiting() }
                ConversationStatus(source: source, agent: agent, onShowTerminal: onShowTerminal)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            // A line a reader takes in at once, on an iPad or a phone on its side.
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
        }
        .overlay { placeholder(list, live: live) }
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

    /// Before the reader gets to the start, once for each first entry: after a
    /// failure, Show Earlier asks again.
    private func loadEarlierAhead() {
        let list = model.conversations.list(source.terminal)
        guard ready, list.more, !list.loadingEarlier, let first = list.items.first?.id,
              askedBefore != first else { return }
        askedBefore = first
        Task { await model.conversations.loadEarlier(source) }
    }

    private func earlier(_ list: ConversationList) -> some View {
        Button {
            Task { await model.conversations.loadEarlier(source) }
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
    private func placeholder(_ list: ConversationList, live: Bool) -> some View {
        if list.items.isEmpty, list.sending.isEmpty {
            if let error = list.error {
                ContentUnavailableView("Couldn't Load the Conversation", systemImage: "exclamationmark.triangle",
                                       description: Text(error))
            } else if list.loaded {
                // An agent at work shows that instead, under where its answer will land.
                if !live {
                    ContentUnavailableView("No Conversation Yet", systemImage: "text.bubble",
                                           description: Text("What you ask and what the agent answers shows up here."))
                }
            } else if ready {
                ConversationLoading()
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
                ConversationWorkingMark(provider: agent.provider, turning: false)
                Text("\(AgentPause.label) · \(pause.shellsLabel)").agentTone(agent)
            } else {
                ConversationWorkingMark(provider: agent.provider)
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
