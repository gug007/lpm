import SwiftUI

/// An agent tab as a conversation instead of a terminal: what was asked, what the
/// agent said, and a line for each thing it did. It covers the terminal, which stays
/// live underneath, so the composer below goes on sending to the same tab.
struct AgentConversationView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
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
    /// Asks about words of an entry, by its id, in a fork; nil for an agent that can't fork.
    var onAskAside: ((String, String) -> Void)? = nil
    /// Opens a new terminal with a shell block's commands typed, ready to run;
    /// nil where the Mac can't.
    var onRunCommand: ((String) -> Void)? = nil
    /// Puts another of the project's tabs on screen; nil where it can't.
    var onOpenTerminal: ((TerminalInfo) -> Void)? = nil
    /// The end of the list is on screen.
    @State private var seesEnd = false
    /// The first entry the last time what came before it was asked for ahead of the reader.
    @State private var askedBefore: String?
    /// The finished turns' work rows opened, by row.
    @State private var opened: Set<String> = []
    /// The ones shut in the detailed view, which draws them open.
    @State private var shut: Set<String> = []
    @State private var cache = ConversationShownCache()
    @State private var stay = ConversationStay()
    @State private var promptAhead = ConversationPromptAhead()
    /// The agent's status once it's held for `ConversationPace.wait`; nil while it changes.
    @State private var settled: Bool?
    @State private var rewinding: ConversationRewind.Plan?
    /// A row a quote's reply is in, to bring into view.
    @State private var reveal: ConversationReveal?
    /// The row at the top of the screen, for the prompt of the turn it's in.
    @State private var top = ConversationTopRow()
    /// A video that got ready while the reader was further up.
    @State private var readyVideo = AgentVideoReady()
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
        // Where this tab's chat and its forks part, which a subagent's chat has none of.
        let forks = source.agent == nil
            ? model.terminals[source.project]?.first { $0.id == source.terminal }?.forks ?? [] : []
        let shown = cache.shown(list.items, live: live, settled: settled, firstNew: firstNew, forks: forks,
                                unfolded: stay.turns, videos: list.agentVideos, as: mode, opened: opened, shut: shut)
        let newRow = shown.newRow
        let named = providerMeta(model.conversationProvider(source)).short
        let actions = ConversationRowActions(source: source, links: shown.links,
                                             onOpenPath: onOpenPath, onReview: onReview, onCompose: onCompose,
                                             onEditPrompt: onEditPrompt,
                                             onFork: onFork, onForkCopy: onForkCopy, onAskAside: onAskAside,
                                             onRunCommand: onRunCommand,
                                             opened: $opened, shut: $shut,
                                             agent: named, agentName: named,
                                             projectLabel: model.projectLabel(source.project),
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
                                             onOpenTab: onOpenTerminal.map { open in
                                                 { id in
                                                     if let tab = model.terminals[source.project]?.first(where: { $0.id == id }) {
                                                         open(tab)
                                                     }
                                                 }
                                             },
                                             onShowItem: { [shown] id in
                                                 guard let place = shown.drawn.place(of: id, in: shown.rows) else { return }
                                                 if place.folded {
                                                     opened.insert(place.row)
                                                     shut.remove(place.row)
                                                 }
                                                 reveal = ConversationReveal(place.row)
                                             },
                                             cut: { item in
                                                 guard item.cut else { return nil }
                                                 return CutPrompt(whole: model.conversations.wholePrompt(source, item),
                                                                  closed: item.closed) { quiet in
                                                     quiet ? await model.conversations.readWholePrompt(source, item)
                                                         : await model.wholePrompt(source, item)
                                                 }
                                             })
        let last = shown.live ? nil : list.items.last?.id
        let preview = shown.working ? ConversationEditPreview.previewed(list.items) : nil
        // The question on screen for a waiting agent, which takes room from the list.
        let question = agent.flatMap { model.agentDialogs.read(terminal: source.terminal, key: $0.id)?.dialog }?.id
        let ahead = promptAhead.read(list.items, loaded: list.loaded, agent: agent)
        // Grey lines where the answer will land, from the moment a prompt goes in until
        // the agent writes something back or its working line shows.
        let awaiting = agent?.pause == nil
            && (list.sending.contains { !$0.queued && $0.onItsWay }
                || (list.loaded && !list.sending.contains(where: \.onItsWay) && (agent?.state == .working || ahead)
                    && (list.items.last?.startsTurn ?? true)))
        // A finished reply that ends on a question waits on the reader.
        let asked = live || ahead || !list.sending.isEmpty ? nil : closingQuestion(list.items.last)
        // An agent waiting at its own input after one waits on that question, when
        // there's no dialog on its screen.
        let waiting = ahead ? nil : agent.flatMap { $0.state == .needsYou ? $0 : nil }
        let waitingOn = waiting != nil && list.sending.isEmpty ? closingQuestion(list.items.last) : nil
        // What the agent asks that no report says it waits on, such as before it
        // starts (ConversationScreenAsk).
        let readsStart = list.loaded && list.error == nil && list.sending.isEmpty && !live
        let placed = PlacedPin.place(list.pins ?? [], in: shown.pinnable, more: list.more,
                                     since: list.items.lazy.compactMap(\.at).first)
        // The prompt line is over the list, or beside it with pins on it.
        let room = placed.isEmpty ? ConversationPinnedPrompt.room(typeSize) : conversationRowGap
        let line = placed.isEmpty ? room : room + 1
        FollowingScrollView(follow: Follow(list: list, agent: agent, question: question),
                            returnToEnd: list.sending.contains { $0.onItsWay && !$0.stay },
                            entries: shown.entries, newest: shown.newest, sent: stay.note(list.sending),
                            ready: readyVideo.row(in: shown.viewed).map { row in { readyVideo.seen(); reveal = .top(of: row) } },
                            start: newRow, reveal: reveal, above: room, drawnAs: mode.rawValue,
                            onSeesEnd: { seesEnd = $0 }, onNearStart: loadEarlierAhead) {
            LazyVStack(alignment: .leading, spacing: conversationRowGap) {
                if list.more { ConversationEarlierButton(source: source, list: list, ready: ready) }
                ForEach(Array(shown.drawn.enumerated()), id: \.element.id) { index, drawn in
                    let row = drawn.row
                    let above = index > 0 ? shown.drawn[index - 1] : nil
                    // Steps under the "New" divider aren't right under the words.
                    let space = drawn.joinsAbove ? 0
                        : spaceAbove(above?.row, row, startsNew: row.id == newRow)
                    ConversationPlacedRow(row: drawn, above: above, space: space, startsNew: row.id == newRow) {
                        // Only the row with the previewed edit is given it, so a new
                        // one leaves the others as they are.
                        ConversationRowView(row: row, live: shown.live,
                                            open: opened.contains(row.id) || shut.contains(row.id),
                                            next: row.id == last, last: row.id == shown.reply,
                                            stoppedAfter: shown.stopped[row.id],
                                            preview: preview.flatMap { row.holds($0) ? $0 : nil },
                                            actions: actions)
                            .equatable()
                    }
                    .id(row.id)
                    .tracked(row.id, at: line, by: top)
                }
                // In the list too: a change under it has the rows above measured again, which
                // moves them under a reader up there.
                if let plan = shown.plan { ConversationPlanCard(todos: plan) }
                if shown.reply == nil, !shown.working, !shown.live, !ahead, !list.items.isEmpty, list.sending.isEmpty {
                    ConversationReadMarkLine(source: source)
                }
                ForEach(list.sending) { prompt in
                    ConversationPendingPrompt(prompt: prompt, agent: actions.agent, links: actions.promptLinks(nil),
                                              onRetry: {
                                                  if onSend(prompt.text) {
                                                      model.conversations.dismissSending(source.terminal, prompt.id)
                                                  }
                                              },
                                              onCloseAndSend: {
                                                  model.input(source.terminal, "\u{1b}")
                                                  if onSend(prompt.text) {
                                                      model.conversations.dismissSending(source.terminal, prompt.id)
                                                  }
                                              },
                                              onEdit: {
                                                  onCompose(prompt.text)
                                                  model.conversations.dismissSending(source.terminal, prompt.id)
                                              },
                                              onShowTerminal: onShowTerminal,
                                              onDismiss: { model.conversations.dismissSending(source.terminal, prompt.id) })
                }
                if awaiting, agent?.state != .working { ConversationAwaiting() }
                if !ahead, let agent, agent.state == .working,
                   !ConversationNotices.died(list.items, provider: model.conversationProvider(source)) {
                    ConversationAtWork(source: source, agent: agent, activity: WorkingActivity.of(list.items),
                                       tokens: WorkingActivity.tokens(list.items))
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, conversationRowGap)
            // A line a reader takes in at once, on an iPad or a phone on its side.
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
            .background(SpeechDragWatcher { model.speech.follow.leave() })
        }
        .overlay(alignment: .top) {
            if placed.isEmpty {
                ConversationPinnedPromptOver(rows: shown.viewed, top: top, room: room, seesEnd: seesEnd) {
                    reveal = .top(of: $0)
                }
            }
        }
        .modifier(ConversationViewLayer(shown: shown, top: top, seesEnd: seesEnd,
                                        opened: $opened, shut: $shut, reveal: $reveal))
        .modifier(ConversationPinsLayer(source: source, pins: list.pins, placed: placed, rows: shown.viewed, top: top,
                                        seesEnd: seesEnd,
                                        opened: Binding { opened } set: { opened = $0; shut.subtract($0) },
                                        reveal: $reveal))
        .modifier(ConversationVideosLayer(source: source, list: list, onCompose: onCompose))
        .onChange(of: list.agentVideos, initial: true) { _, made in readyVideo.read(made, seesEnd: seesEnd) }
        .onChange(of: seesEnd) { _, now in if now { readyVideo.seen() } }
        .overlay { placeholder(list, live: live) }
        // What was opened to read the turns before a new prompt shuts, so it doesn't
        // push the new turn down. A reader who stayed up there is still reading it.
        .onChange(of: list.items.last(where: \.isPrompt)?.id) { was, now in
            if was != nil, now != nil, !stay.on { opened.removeAll() }
        }
        .modifier(ConversationStayLayer(sending: list.sending, seesEnd: seesEnd,
                                        live: shown.working ? list.items.last(where: \.startsTurn)?.id : nil,
                                        stay: $stay))
        .modifier(ConversationAgentsLayer(source: source, items: list.items, live: live,
                                          busy: agent?.state == .working, surface: surface,
                                          onOpenPath: onOpenPath, onCompose: onCompose))
        .modifier(ConversationAskDock(source: source, waiting: waiting, items: list.items,
                                      question: waitingOn ?? asked, answering: awaiting,
                                      readsScreen: readsStart && !list.items.isEmpty, surface: surface,
                                      onSend: onSend, onShowTerminal: onShowTerminal, onFocusComposer: onFocusComposer))
        .modifier(ConversationRewindPrompt(source: source, plan: $rewinding,
                                           busy: model.rewinding.contains(source.terminal),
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
        .task(id: waiting.map { "\($0.id)|\($0.since ?? 0)" }) {
            guard let waiting else { return }
            await model.agentDialogs.follow(project: source.project, terminal: source.terminal, key: waiting.id)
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
                    ConversationStartAsk(source: source, onShowTerminal: onShowTerminal, onSend: onSend,
                                         onOpenTerminal: onOpenTerminal)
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

/// The agent at work, at the end of the list: on what, or what holds it up.
private struct ConversationAtWork: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let agent: ProjectAgentRow
    /// What the agent is at, for the line under its newest entry.
    let activity: WorkingActivity?
    let tokens: Int?

    var body: some View {
        if let pause = agent.pause {
            HStack(spacing: 6) {
                ConversationWorkingMark(provider: agent.provider, breathing: false)
                Text("\(AgentPause.label) · \(pause.shellsLabel)").agentTone(agent)
            }
            .font(.subheadline.weight(.medium))
            .accessibilityElement(children: .combine)
        } else if case .retry(let reason, let next, let attempt, let of) = model.conversations.list(source.key).held {
            ConversationRetryingLine(provider: agent.provider, reason: reason, next: next, attempt: attempt, of: of)
        } else {
            ConversationWorkingLine(agent: agent, activity: activity, tokens: tokens)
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
