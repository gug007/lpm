import SwiftUI

/// What the agent asks, pinned over the composer and out of the list, so its answers
/// are at hand wherever the reader has scrolled to: the question on its terminal, or
/// the one its reply ends on when there are answers to pick from. A long one keeps to
/// part of the screen and scrolls, with the chat still above. A reply's question stays
/// folded once the agent goes from finished to waiting on it, and the next one comes
/// unfolded. Over the chat of an agent it sent off, only what the terminal asks shows.
/// The desktop's ConversationAskDock.
struct ConversationAskDock: ViewModifier {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    /// The agent while it waits on an answer.
    let waiting: ProjectAgentRow?
    let items: [ConversationItem]
    /// What the agent's last reply asks.
    let question: ClosingQuestion?
    /// An answer is on its way: only a question still on the terminal shows.
    let answering: Bool
    /// The terminal may ask what no report says the agent waits on (ConversationScreenAsk).
    let readsScreen: Bool
    let surface: Color
    let onSend: (String) -> Bool
    let onOpenPath: (String) -> Void
    let onShowTerminal: () -> Void
    let onFocusComposer: () -> Void
    @State private var height: CGFloat = 0
    @State private var tray: CGFloat = 0
    /// The question folded to its line.
    @State private var foldedOn: String?

    private enum Ask {
        case dialog(ProjectAgentRow, AgentDialogRead, AgentDialog, step: ConversationItem?)
        case reply(ClosingQuestion, ProjectAgentRow?)
        /// The agent needs the reader, and what for can't be read.
        case unread(ProjectAgentRow)
        case screen
    }

    private var ask: Ask? {
        // An agent's own chat shows in place of this one.
        let away = model.conversations.openAgents[source.terminal] != nil
        if let waiting {
            if let read = model.agentDialogs.read(terminal: source.terminal, key: waiting.id), let dialog = read.dialog {
                return .dialog(waiting, read, dialog,
                               step: ConversationAsk.stepAsked(ConversationAsk.askedSteps(items), dialog))
            }
            if answering || (away && question != nil) { return nil }
            return question.map { .reply($0, waiting) } ?? .unread(waiting)
        }
        if readsScreen, model.agentDialogs.startRead(terminal: source.terminal)?.dialog != nil { return .screen }
        guard !away, let question, !question.options.isEmpty else { return nil }
        return .reply(question, nil)
    }

    /// The step the question still to answer asks about.
    private func asked(_ ask: Ask?) -> String? {
        guard case .dialog(_, let read, _, let step)? = ask,
              !model.agentDialogs.isAnswered(read) || model.agentDialogs.ticks[read.terminalId] != nil else { return nil }
        return step?.id
    }

    func body(content: Content) -> some View {
        let ask = ask
        let asked = asked(ask)
        let most = height > 0 ? AskCardLayout.most(of: height, tray: tray) : .infinity
        content
            .environment(\.askedStep, AskedStep(id: asked, answered: model.askedSteps.answered))
            .environment(\.trayRoom, ask != nil && height > 0 ? height * AskCardLayout.trayShare : nil)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let ask {
                    AskDockLayout(most: most) {
                        ScrollView {
                            card(ask)
                                .environment(\.askRoom, most.isFinite ? most - 12 : nil)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .frame(maxWidth: 680)
                                .frame(maxWidth: .infinity)
                        }
                        .scrollBounceBehavior(.basedOnSize)
                    }
                    .background(surface)
                }
            }
            // The space on offer, not what's in it: a card still as tall as before the
            // keyboard came up would keep reading as the room it has.
            .frame(minHeight: 0, maxHeight: .infinity, alignment: .bottom)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
            .onPreferenceChange(ConversationTrayHeight.self) { tray = $0 }
            .onChange(of: asked, initial: true) { _, step in
                if step == nil, model.conversations.openAgents[source.terminal] != nil {
                    model.askedSteps.forget(source.terminal)
                } else {
                    model.askedSteps.note(source.terminal, step)
                }
            }
            .onDisappear { model.askedSteps.forget(source.terminal) }
    }

    @ViewBuilder
    private func card(_ ask: Ask) -> some View {
        switch ask {
        case .dialog(let agent, let read, let dialog, let step):
            ConversationAskCard(source: source, agent: agent, read: read, dialog: dialog, step: step,
                                open: onShowTerminal, onOpenPath: onOpenPath, onFocusComposer: onFocusComposer)
        case .reply(let question, let agent):
            ConversationAskQuestion(agent: name, since: agent?.since, question: question,
                                    screen: agent.map { model.agentDialogs.screen(terminal: source.terminal, key: $0.id) },
                                    folded: foldedOn == question.question,
                                    onFold: { foldedOn = $0 ? question.question : nil },
                                    onSend: onSend, onAnswer: onFocusComposer, open: onShowTerminal)
                .id(question.question)
        case .unread(let agent):
            let screen = model.agentDialogs.screen(terminal: source.terminal, key: agent.id)
            VStack(alignment: .leading, spacing: 8) {
                ConversationAskHeader(agent: name, since: agent.since, open: onShowTerminal)
                if !screen.isEmpty { ConversationScreenTail(lines: screen) }
            }
            .modifier(AskCardFrame())
        case .screen:
            ConversationScreenAsk(source: source, onShowTerminal: onShowTerminal)
        }
    }

    private var name: String { providerMeta(model.conversationProvider(source)).short }
}

/// The card a question sits on in a conversation.
struct AskCardFrame: ViewModifier {
    var vertical: CGFloat = 12

    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 12)
            .padding(.vertical, vertical)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(Color.orange.opacity(0.32))
            }
    }
}

/// As tall as what it holds, up to `most`.
struct AskDockLayout: Layout {
    let most: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let only = subviews.first else { return .zero }
        let size = only.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil))
        return CGSize(width: proposal.width ?? size.width, height: min(size.height, most))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(bounds.size))
    }
}
