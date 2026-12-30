import SwiftUI

/// What a conversation's rows do beyond showing themselves.
struct ConversationRowActions {
    let source: AnswerSource
    /// The files the steps touched, for the names answers give them.
    let links: ConversationFileLinks
    let onOpenPath: (String) -> Void
    /// Opens the project's review at a file it changed, by its path in the project.
    var onReview: (String?) -> Void = { _ in }
    /// Puts text in the tab's composer.
    let onCompose: (String) -> Void
    /// Puts a prompt back in the composer to send again, by its words, entry and picture count.
    var onEditPrompt: ((String, String, Int) -> Void)?
    /// Continue the session up to the end of an entry's turn, by its id, in a new
    /// tab or a copy of the project; nil where it can't fork there.
    let onFork: ((String) -> Void)?
    let onForkCopy: ((String) -> Void)?
    /// Asks about words of an entry, by its id, in a fork; nil for an agent that can't fork.
    var onAskAside: ((String, String) -> Void)?
    /// Keeps words of an entry as a to-do of the project; nil on a Mac without them.
    var onTodo: ((String) -> Void)?
    /// Opens a new terminal with a shell block's commands typed; nil where the Mac can't.
    var onRunCommand: ((String) -> Void)?
    /// The work rows opened, finished turns' and runs of steps', by row.
    let opened: Binding<Set<String>>
    /// The finished turns' work rows shut in the detailed view, which draws them open.
    var shut: Binding<Set<String>> = .constant([])
    /// The agent, as a notice names it.
    var agent = "the agent"
    /// The agent, as the lock screen names a reply read aloud.
    var agentName = "Agent"
    /// Its project, under that name: a copy by its own label.
    var projectLabel = ""
    /// Sends a prompt to the tab's agent; false when it couldn't go.
    var onSend: (String) -> Bool = { _ in false }
    var onShowTerminal: () -> Void = {}
    /// Asks to go back to before a prompt; nil unless Claude Code is between turns.
    var onRewind: ((ConversationItem) -> Void)?
    /// The tab's agent, such as "claude" or "codex", as its replies name their model.
    var provider = "claude"
    /// How full the context window is now, which the newest compacted notice (`compaction`) tells.
    var meter: ConversationMeter?
    var compaction: String?
    /// The entries the reply lines a prompt quotes are looked for in.
    var entries: [ConversationItem]?
    /// Puts another of the project's tabs on screen, by its terminal id: a fork's original, or a fork.
    var onOpenTab: ((String) -> Void)?
    /// Brings an entry into view.
    var onShowItem: ((String) -> Void)?
    /// The rest of a prompt too long for the list, as read so far; nil for any other.
    var cut: (ConversationItem) -> CutPrompt? = { _ in nil }

    /// What a prompt's body does with what it names; `prompt` is its entry.
    func promptLinks(_ prompt: String?) -> ConversationPromptLinks {
        let quotes = prompt.flatMap { id in
            entries.map { ConversationQuoteLookup(items: $0, prompt: id, agent: agentName) }
        }
        return ConversationPromptLinks(files: links, onOpenPath: onOpenPath, quotes: quotes, onShowItem: onShowItem)
    }
}

/// One row of an agent's conversation. Equatable, so the screen drawn again for
/// another entry, another tab or a status push leaves the rows that didn't change.
struct ConversationRowView: View, Equatable {
    let row: ConversationRow
    /// The agent is at work or waiting: a call without its result is going on now.
    let live: Bool
    /// A finished turn's work row is opened, or a reply's changed files show.
    var open = false
    /// It's the last entry and the agent is idle, so a notice offers the next step.
    var next = false
    /// It's the reply the session ends on, whose line offers Mark as Read.
    var last = false
    /// How long a stopped turn ran, in seconds, for its notice.
    var stoppedAfter: Int?
    /// The edit whose diff shows under its line: the newest in the turn the agent is on.
    var preview: String?
    let actions: ConversationRowActions

    static func == (a: Self, b: Self) -> Bool {
        a.row == b.row && a.live == b.live && a.open == b.open && a.next == b.next && a.last == b.last
            && a.stoppedAfter == b.stoppedAfter && a.preview == b.preview && a.actions.agent == b.actions.agent
            && a.actions.agentName == b.actions.agentName && a.actions.projectLabel == b.actions.projectLabel
            && a.actions.provider == b.actions.provider && a.meter == b.meter
            && a.actions.source == b.actions.source
            && a.actions.links == b.actions.links
            && (a.actions.onFork == nil) == (b.actions.onFork == nil)
            && (a.actions.onRewind == nil) == (b.actions.onRewind == nil)
            && (a.actions.onForkCopy == nil) == (b.actions.onForkCopy == nil)
            && (a.actions.onAskAside == nil) == (b.actions.onAskAside == nil)
            && (a.actions.onTodo == nil) == (b.actions.onTodo == nil)
            && (a.actions.onRunCommand == nil) == (b.actions.onRunCommand == nil)
            && (a.actions.onOpenTab == nil) == (b.actions.onOpenTab == nil)
    }

    /// The context meter, for the row that holds the newest compacted notice.
    private var meter: ConversationMeter? {
        guard let compaction = actions.compaction, row.holds(compaction) else { return nil }
        return actions.meter
    }

    var body: some View {
        switch row {
        case .steps(let steps, let over):
            ConversationStepsRow(id: row.id, steps: steps, over: over, live: live, preview: preview, actions: actions)
        case .agent(let item):
            if let tool = item.tool, let run = tool.agent {
                ConversationAgentCard(source: actions.source, item: item, tool: tool, run: run, live: live,
                                      onOpenPath: actions.onOpenPath)
            }
        case .agents(let items):
            ConversationAgentsCard(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath)
        case .plan(_, let todos):
            ConversationPlanCard(todos: todos)
        case .proposal(let item):
            if let tool = item.tool, let plan = tool.plan {
                switch ConversationProposal.state(tool, live: live) {
                case .waiting: ConversationProposalCard(plan: plan, source: actions.source)
                case let state: ConversationProposalFold(plan: plan, state: state, source: actions.source)
                }
            }
        case .work(let work):
            ConversationWorkRow(id: row.id, work: work, live: live, actions: actions)
        case .day(let day, _):
            ConversationDayDivider(day: day)
        case .gap(let hours, _):
            ConversationGapDivider(hours: hours)
        case .fork(let mark):
            ConversationForkRule(mark: mark, onOpen: mark.tab.flatMap { tab in actions.onOpenTab.map { open in { open(tab) } } })
        case .videos(let place):
            AgentVideosView(place: place, actions: actions)
        case .turnEnd(let end):
            ConversationTurnEndView(end: end, source: actions.source, held: live, onOpenPath: actions.onOpenPath,
                                    onReview: actions.onReview)
        case .stopped(let item, let recap):
            if case .notice(let text, let kind) = item.kind {
                ConversationNoticeView(text: text, kind: kind, at: item.at, after: stoppedAfter, next: next, actions: actions,
                                       recap: recap)
            }
        case .item(let item):
            switch item.kind {
            case .prompt(let text, let images):
                ConversationPrompt(text: text, images: images, at: item.at, origin: item.origin,
                                   image: (actions.source, item.id), links: actions.promptLinks(item.id),
                                   cut: actions.cut(item),
                                   pin: PinnableMessage(item),
                                   onCompose: { text in
                                       if let edit = actions.onEditPrompt { edit(text, item.id, images) }
                                       else { actions.onCompose(text) }
                                   },
                                   onRewind: actions.onRewind.map { rewind in { rewind(item) } },
                                   onFork: actions.onFork.map { fork in { fork(item.id) } },
                                   onCollapse: { actions.opened.wrappedValue.removeAll() })
            case .text(let text):
                answer(text, at: item.id, reply: false, media: ConversationMedia.placed([item]), pin: PinnableMessage(item))
            case .tool:
                ConversationStepsCard(steps: [.tool(item)], live: live, actions: actions)
            case .notice(let text, let kind):
                ConversationNoticeView(text: text, kind: kind, at: item.at, after: stoppedAfter, next: next, resumed: item.resumed,
                                       actions: actions, meter: meter)
            case .teammate(let messages):
                ConversationTeammates(messages: messages, at: item.at)
            }
        case .reply(let item, let lead, let meta):
            answer((lead + [item]).compactMap(\.answer).joined(separator: "\n\n"), at: item.id, reply: true,
                   media: ConversationMedia.placed(lead + [item]), meta: meta, pin: PinnableMessage(item, lead: lead))
        }
    }

    private func answer(_ text: String, at: String, reply: Bool,
                        media: (made: [ConversationMedia], named: [ConversationMedia]),
                        meta: ConversationReplyMeta? = nil, pin: PinnableMessage?) -> some View {
        ConversationAnswer(text: text, item: at, links: actions.links, reply: reply, project: actions.source.project,
                           source: actions.source, media: media,
                           reading: reply ? ConversationReading(id: "\(actions.source.terminal):\(row.id)",
                                                                title: actions.agentName,
                                                                subtitle: actions.projectLabel.isEmpty
                                                                    ? actions.source.project : actions.projectLabel) : nil,
                           meta: meta, undoHeld: live, provider: actions.provider, last: last,
                           filesOpen: reply && open, onFiles: { toggleOpen() }, onReview: actions.onReview,
                           onOpenPath: actions.onOpenPath,
                           onCompose: actions.onCompose, pin: pin, onFork: actions.onFork.map { fork in { fork(at) } },
                           onForkCopy: actions.onForkCopy.map { fork in { fork(at) } },
                           onAskAside: actions.onAskAside.map { ask in { ask(at, $0) } },
                           onTodo: actions.onTodo,
                           onRunCommand: actions.onRunCommand)
            .equatable()
    }
}

extension ConversationRowView {
    /// A reply's changed files, kept open by its row as a work row's steps are.
    fileprivate func toggleOpen() {
        let id = row.id
        if actions.opened.wrappedValue.contains(id) {
            actions.opened.wrappedValue.remove(id)
        } else {
            actions.opened.wrappedValue.insert(id)
        }
    }
}

private extension ConversationItem {
    var answer: String? {
        if case .text(let text) = kind { return text }
        return nil
    }
}

/// A prompt sent from here that the transcript doesn't have yet: on its way,
/// typed into the turn under way for the agent to take at its next step, or, when
/// it never showed up, a failure that can go again. A shell command runs in the
/// terminal until then, and what a "/" command did may show only there.
struct ConversationPendingPrompt: View {
    let prompt: PendingPrompt
    /// The agent, as the line names it.
    let agent: String
    var links = ConversationPromptLinks()
    /// One of the tab's messages is on its way back from the agent's queue.
    var takingBack = false
    var onRetry: () -> Void = {}
    var onCloseAndSend: () -> Void = {}
    var onEdit: () -> Void = {}
    /// Takes it out of the agent's queue and back to the composer; nil where it can't.
    var onTakeBack: (() -> Void)? = nil
    var onShowTerminal: () -> Void = {}
    var onDismiss: () -> Void = {}

    var body: some View {
        VStack(alignment: .trailing, spacing: 4) {
            HStack {
                Spacer(minLength: 40)
                ConversationPromptBubble(text: prompt.text, links: links, failed: prompt.failed)
            }
            if prompt.failed {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { failure; choices }
                    VStack(alignment: .trailing, spacing: 4) { failure; HStack(spacing: 12) { choices } }
                }
                .font(.caption)
                .padding(.trailing, 6)
            } else if prompt.inTerminal {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { inTerminal; terminalChoices }
                    VStack(alignment: .trailing, spacing: 4) { inTerminal; HStack(spacing: 12) { terminalChoices } }
                }
                .font(.caption)
                .padding(.trailing, 6)
            } else if prompt.shell {
                HStack(spacing: 12) {
                    HStack(spacing: 4) {
                        ProgressView().controlSize(.mini)
                        Text("Running in the terminal")
                    }
                    .foregroundStyle(.secondary)
                    Button("Dismiss", action: onDismiss)
                }
                .font(.caption)
                .padding(.trailing, 6)
            } else if prompt.queued {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { waiting; takeBack }
                    VStack(alignment: .trailing, spacing: 4) { waiting; takeBack }
                }
                .font(.caption)
                .padding(.trailing, 6)
            } else {
                HStack(spacing: 4) {
                    ProgressView().controlSize(.mini)
                    Text("Sending…")
                }
                .font(.caption)
                .foregroundStyle(.secondary)
                .padding(.trailing, 6)
            }
        }
    }

    private var waiting: some View {
        HStack(spacing: 4) {
            Image(systemName: "clock")
            Text("Sent · \(agent) reads it at its next step")
        }
        .foregroundStyle(.secondary)
    }

    @ViewBuilder
    private var takeBack: some View {
        if let onTakeBack {
            Button(action: onTakeBack) { Label("Edit", systemImage: "pencil") }
                .disabled(takingBack)
        }
    }

    private var inTerminal: some View {
        Label("Sent to the terminal", systemImage: "terminal").foregroundStyle(.secondary)
    }

    @ViewBuilder
    private var terminalChoices: some View {
        Button("Show Terminal", action: onShowTerminal)
        Button("Dismiss", action: onDismiss)
    }

    private var failure: some View {
        Label(whatHappened, systemImage: "exclamationmark.circle").foregroundStyle(.red)
    }

    private var whatHappened: String {
        switch prompt.heldBy {
        case nil: "Didn't reach the agent"
        case .quit: "\(agent) isn't running in this tab"
        case .asks: "\(agent) is waiting for an answer"
        case .closes, .stays: "\(agent) has something open in the terminal"
        }
    }

    @ViewBuilder
    private var choices: some View {
        if prompt.heldBy == .stays || prompt.heldBy == .quit {
            Button(action: onShowTerminal) { Label("Show Terminal", systemImage: "terminal") }
        }
        if prompt.heldBy == .closes {
            Button(action: onCloseAndSend) { Label("Close and Send", systemImage: "arrow.clockwise") }
        } else {
            Button(action: onRetry) { Label("Retry", systemImage: "arrow.clockwise") }
        }
        Button(action: onEdit) { Label("Edit", systemImage: "pencil") }
        Button(action: onDismiss) { Label("Dismiss", systemImage: "xmark") }
            .foregroundStyle(.secondary)
    }
}
