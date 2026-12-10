import SwiftUI

/// An agent tab as a conversation instead of a terminal: what was asked, what the
/// agent said, and a line for each thing it did. It covers the terminal, which stays
/// live underneath, so the composer below goes on sending to the same tab.
struct AgentConversationView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    @AppStorage(ConversationDensity.storageKey) private var density = ConversationDensity.standard
    let source: AnswerSource
    /// The terminal's, behind a dark conversation.
    let background: Color
    let onOpenPath: (String) -> Void
    /// Puts text in the tab's composer: a quote to answer, a prompt to send again.
    let onCompose: (String) -> Void
    /// Puts a prompt back in the composer to send again, by its words, entry and picture count.
    var onEditPrompt: ((String, String, Int) -> Void)? = nil
    /// Shows the terminal, for what can only be answered there.
    let onShowTerminal: () -> Void
    /// Opens the project's review at a file, by its path in the project.
    var onReview: (String?) -> Void = { _ in }
    /// Focuses the tab's composer: told no, the agent waits to hear what to do instead.
    var onFocusComposer: () -> Void = {}
    /// Sends a prompt to the tab's agent; false when it couldn't go.
    var onSend: (String) -> Bool = { _ in false }
    /// Has Claude Code rewind to before a prompt (`true`: its files too); nil for
    /// another agent or a Mac that can't. Gives what went wrong.
    var onRewind: ((ConversationRewind.Plan, Bool) async -> String?)? = nil
    /// Continue the session up to the end of an entry's turn, by its id, in a new
    /// tab or a copy of the project; nil where it can't fork there.
    var onFork: ((String) -> Void)? = nil
    var onForkCopy: ((String) -> Void)? = nil
    /// Opens a new terminal with a shell block's commands typed, ready to run;
    /// nil where the Mac can't.
    var onRunCommand: ((String) -> Void)? = nil
    /// The end of the list is on screen.
    @State private var seesEnd = false
    /// The first entry the last time what came before it was asked for ahead of the reader.
    @State private var askedBefore: String?
    /// The finished turns' work rows opened, by row.
    @State private var opened: Set<String> = []
    @State private var cache = ConversationShownCache()
    @State private var promptAhead = ConversationPromptAhead()
    /// The agent's status once it's held for `ConversationPace.wait`; nil while it changes.
    @State private var settled: Bool?
    @State private var rewinding: ConversationRewind.Plan?
    /// A row a quote's reply is in, to bring into view.
    @State private var reveal: ConversationReveal?
    /// The row at the top of the screen, for the prompt of the turn it's in.
    @State private var top = ConversationTopRow()
    @Environment(\.dynamicTypeSize) private var typeSize

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var surface: Color { scheme == .dark ? background : Color(.systemBackground) }

    var body: some View {
        let list = model.conversations.list(source.terminal)
        let agent = model.agentRow(terminal: source.terminal, project: source.project)
        // The agent is at work or waiting on an answer. The rows take it with the
        // entries it goes with (`ConversationPace`).
        let live = agent?.state == .working || agent?.state == .needsYou
        // What came in since the reader last looked starts under a divider.
        let firstNew = model.conversations.seen.firstNew(source.terminal, in: list.items)
        let shown = cache.shown(list.items, live: live, settled: settled, firstNew: firstNew)
        let newRow = shown.newRow
        let named = agent.map { providerMeta($0.provider).short }
        let actions = ConversationRowActions(source: source, links: shown.links,
                                             onOpenPath: onOpenPath, onReview: onReview, onCompose: onCompose,
                                             onEditPrompt: onEditPrompt,
                                             onFork: onFork, onForkCopy: onForkCopy, onRunCommand: onRunCommand,
                                             opened: $opened,
                                             agent: named ?? "the agent", agentName: named ?? "Agent",
                                             onSend: onSend,
                                             onShowTerminal: onShowTerminal,
                                             onRewind: onRewind != nil && !shown.live
                                                 ? { item in
                                                     guard let plan = ConversationRewind.plan(list.items, id: item.id) else { return }
                                                     Task { rewinding = await model.withLpmFiles(plan) }
                                                 } : nil,
                                             provider: model.conversationProvider(source),
                                             meter: shown.compaction == nil ? nil : model.conversationMeter(source),
                                             compaction: shown.compaction,
                                             entries: list.items,
                                             onShowItem: { [rows = shown.rows] id in
                                                 if let row = rows.first(where: { $0.holds(id) }) {
                                                     reveal = ConversationReveal(row.id)
                                                 }
                                             })
        let last = shown.live ? nil : list.items.last?.id
        let preview = shown.working ? ConversationEditPreview.previewed(list.items) : nil
        // The question on screen for a waiting agent: the list ends on it.
        let dialog = agent.flatMap { model.agentDialogs.read(terminal: source.terminal, key: $0.id)?.dialog }
        let question = dialog?.id
        let ahead = promptAhead.read(list.items, loaded: list.loaded, agent: agent)
        let note: JumpNote? = agent?.state == .needsYou && !ahead
            ? .needsYou(question: dialog.flatMap { $0.question.isEmpty ? nil : $0.question })
            : shown.newest.map { .newest($0) }
        // Grey lines where the answer will land, from the moment a prompt goes in until
        // the agent writes something back.
        let awaiting = agent?.pause == nil
            && (list.sending.contains { !$0.queued && !$0.failed }
                || (list.loaded && !list.sending.contains { !$0.failed } && (agent?.state == .working || ahead)
                    && (list.items.last?.startsTurn ?? true)))
        // A finished reply that ends on a question waits on the reader.
        let asked = live || ahead || !list.sending.isEmpty ? nil : closingQuestion(list.items.last)
        // An agent waiting at its own input after one: the status card puts the
        // question, when there's no dialog on its screen.
        let waitingOn = agent?.state == .needsYou && !ahead && list.sending.isEmpty
            ? closingQuestion(list.items.last) : nil
        // What the agent asks before it starts, in place of an empty chat or under
        // one nothing has reported on yet (ConversationScreenAsk).
        let readsStart = list.loaded && list.error == nil && list.sending.isEmpty
            && (list.items.isEmpty ? !live : agent == nil || agent?.state == .idle)
        let room = ConversationPinnedPrompt.room(typeSize)
        FollowingScrollView(follow: Follow(list: list, agent: agent, question: question),
                            returnToEnd: list.sending.contains { !$0.failed }, entries: shown.entries, note: note,
                            start: newRow, reveal: reveal, above: room,
                            onSeesEnd: { seesEnd = $0 }, onNearStart: loadEarlierAhead) {
            VStack(alignment: .leading, spacing: 14) {
                LazyVStack(alignment: .leading, spacing: conversationRowGap) {
                    if list.more { ConversationEarlierButton(source: source, list: list, ready: ready) }
                    ForEach(Array(shown.rows.enumerated()), id: \.element.id) { index, row in
                        VStack(alignment: .leading, spacing: 14) {
                            if row.id == newRow { ConversationNewDivider() }
                            // Only the row with the previewed edit is given it, so a new
                            // one leaves the others as they are.
                            ConversationRowView(row: row, live: shown.live, open: opened.contains(row.id),
                                                next: row.id == last, stoppedAfter: shown.stopped[row.id],
                                                preview: preview.flatMap { row.holds($0) ? $0 : nil },
                                                actions: actions)
                                .equatable()
                        }
                        // Steps under the "New" divider aren't right under the words.
                        .spaced(spaceAbove(index > 0 ? shown.rows[index - 1] : nil, row,
                                           compact: density == .compact && row.id != newRow))
                        .id(row.id)
                        .onGeometryChange(for: Bool.self) { proxy in
                            let frame = proxy.frame(in: .scrollView)
                            return frame.minY <= room && frame.maxY > room
                        } action: { atTop in
                            if atTop, top.row != row.id { top.row = row.id }
                        }
                    }
                }
                if let plan = shown.plan { ConversationPlanCard(todos: plan) }
                ForEach(list.sending) { prompt in
                    ConversationPendingPrompt(prompt: prompt, agent: actions.agent, links: actions.promptLinks(nil),
                                              onRetry: {
                                                  if onSend(prompt.text) {
                                                      model.conversations.dismissSending(source.terminal, prompt.id)
                                                  }
                                              },
                                              onEdit: {
                                                  onCompose(prompt.text)
                                                  model.conversations.dismissSending(source.terminal, prompt.id)
                                              },
                                              onDismiss: { model.conversations.dismissSending(source.terminal, prompt.id) })
                }
                if awaiting { ConversationAwaiting() }
                ConversationStatus(source: source, agent: ahead ? nil : agent, step: ConversationAsk.askedStep(list.items),
                                   activity: WorkingActivity.of(list.items),
                                   tokens: WorkingActivity.tokens(list.items),
                                   question: waitingOn, onSend: onSend,
                                   onShowTerminal: onShowTerminal, onFocusComposer: onFocusComposer)
                if readsStart && !list.items.isEmpty {
                    ConversationScreenAsk(source: source, onShowTerminal: onShowTerminal)
                }
                if let asked, !asked.options.isEmpty {
                    ConversationAskedReply(agent: named ?? "The agent", asked: asked, onSend: onSend,
                                           onAnswer: onFocusComposer)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            // A line a reader takes in at once, on an iPad or a phone on its side.
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
            .background(SpeechDragWatcher { model.speech.follow.leave() })
        }
        .overlay(alignment: .top) {
            ConversationPinnedPromptOver(rows: shown.rows, top: top) { reveal = ConversationReveal($0) }
        }
        .overlay { placeholder(list, live: live) }
        // What was opened to read the turns before a new prompt shuts, so it doesn't
        // push the new turn down.
        .onChange(of: list.items.last(where: \.isPrompt)?.id) { was, now in
            if was != nil, now != nil { opened.removeAll() }
        }
        .modifier(ConversationAgentsLayer(source: source, items: list.items, live: live,
                                          busy: agent?.state == .working, surface: surface,
                                          onOpenPath: onOpenPath, onCompose: onCompose))
        .modifier(ConversationRewindPrompt(plan: $rewinding, busy: model.rewinding.contains(source.terminal),
                                           rewind: { await onRewind?($0, $1) ?? nil }, onCompose: onCompose))
        .modifier(ConversationCommandSheets(source: source, rewinding: $rewinding))
        .modifier(SpeechBarInset(store: model.speech, background: surface))
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(surface)
        .task(id: live) {
            settled = nil
            try? await Task.sleep(for: ConversationPace.wait)
            guard !Task.isCancelled else { return }
            settled = live
        }
        .onAppear {
            model.conversations.seen.begin(source.terminal)
            // Codex's models and every agent's levels go by the names the Mac gives them.
            if model.canLaunchAgents, model.agentLaunch.options == nil { model.agentLaunch.loadOptions() }
        }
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
        .task(id: readsStart ? "\(source.terminal)|\(ready)" : nil) {
            guard readsStart, ready else { return }
            await model.agentDialogs.followStart(project: source.project, terminal: source.terminal)
        }
    }

    private func closingQuestion(_ last: ConversationItem?) -> ClosingQuestion? {
        guard case .text(let text) = last?.kind else { return nil }
        return ClosingQuestion.of(text)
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

    @ViewBuilder
    private func placeholder(_ list: ConversationList, live: Bool) -> some View {
        if list.items.isEmpty, list.sending.isEmpty {
            if let error = list.error {
                ContentUnavailableView("Couldn't Load the Conversation", systemImage: "exclamationmark.triangle",
                                       description: Text(error))
            } else if list.loaded {
                // An agent at work shows that instead, under where its answer will land.
                if !live {
                    ConversationStartAsk(source: source, onShowTerminal: onShowTerminal)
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
    let step: ConversationItem?
    /// What the agent is at, for the line under its newest entry.
    var activity: WorkingActivity?
    var tokens: Int?
    /// What the agent's last reply asks, when it waits at its own input.
    var question: ClosingQuestion?
    var onSend: (String) -> Bool = { _ in false }
    let onShowTerminal: () -> Void
    let onFocusComposer: () -> Void

    var body: some View {
        if let agent {
            switch agent.state {
            case .working: working(agent)
            case .needsYou: needsYou(agent)
            case .error, .done, .idle: EmptyView()
            }
        }
    }

    @ViewBuilder
    private func working(_ agent: ProjectAgentRow) -> some View {
        if let pause = agent.pause {
            HStack(spacing: 6) {
                ConversationWorkingMark(provider: agent.provider, breathing: false)
                Text("\(AgentPause.label) · \(pause.shellsLabel)").agentTone(agent)
            }
            .font(.subheadline.weight(.medium))
            .accessibilityElement(children: .combine)
        } else {
            ConversationWorkingLine(agent: agent, activity: activity, tokens: tokens)
        }
    }

    @ViewBuilder
    private func needsYou(_ agent: ProjectAgentRow) -> some View {
        Group {
            if let read = model.agentDialogs.read(terminal: source.terminal, key: agent.id), let dialog = read.dialog {
                ConversationAskCard(source: source, agent: agent, read: read, dialog: dialog, step: step,
                                    open: onShowTerminal, onFocusComposer: onFocusComposer)
            } else if let question {
                ConversationAskQuestion(agent: providerMeta(agent.provider).short, since: agent.since,
                                        question: question,
                                        screen: model.agentDialogs.screen(terminal: source.terminal, key: agent.id),
                                        onSend: onSend, onAnswer: onFocusComposer, open: onShowTerminal)
                    .id(question.question)
            } else {
                let screen = model.agentDialogs.screen(terminal: source.terminal, key: agent.id)
                VStack(alignment: .leading, spacing: 8) {
                    ConversationAskHeader(agent: providerMeta(agent.provider).short, asking: false, since: agent.since,
                                          open: onShowTerminal)
                    if !screen.isEmpty {
                        ConversationScreenTail(lines: screen)
                    }
                }
            }
        }
        .task(id: "\(agent.id)|\(agent.since ?? 0)") {
            await model.agentDialogs.follow(project: source.project, terminal: source.terminal, key: agent.id)
        }
    }
}

/// Above a conversation's oldest entry shown, while there are earlier ones to load.
struct ConversationEarlierButton: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let list: ConversationList
    let ready: Bool

    var body: some View {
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
}
