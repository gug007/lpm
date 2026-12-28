import SwiftUI

/// The own chat of an agent the tab's one sent off, over the tab's: what it was asked,
/// each step it took and what it found, under a bar back to main (desktop
/// AgentConversationView.tsx).
struct ConversationAgentChat: View {
    @Environment(AppModel.self) private var model
    /// The tab's, naming the agent.
    let source: AnswerSource
    let agent: TrayAgent
    /// The tab's own agent, which sent it off.
    let main: String
    let surface: Color
    let onOpenPath: (String) -> Void
    let onCompose: (String) -> Void
    let onBack: () -> Void
    @AppStorage(ConversationViewMode.storageKey) private var mode = ConversationViewMode.standard
    @State private var cache = ConversationShownCache()
    @State private var opened: Set<String> = []
    @State private var shut: Set<String> = []
    @State private var seesEnd = false
    @State private var top = ConversationTopRow()
    @State private var reveal: ConversationReveal?
    @State private var askedBefore: String?

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var working: Bool { agent.state == .working }

    var body: some View {
        let list = model.conversations.list(source.key)
        let shown = cache.shown(list.items, live: working, settled: working, firstNew: nil,
                                as: mode, opened: opened, shut: shut)
        let actions = ConversationRowActions(source: source, links: shown.links, onOpenPath: onOpenPath,
                                             onCompose: onCompose, onFork: nil, onForkCopy: nil, opened: $opened, shut: $shut,
                                             agent: "the agent", agentName: "Agent",
                                             projectLabel: model.projectLabel(source.project), entries: list.items,
                                             cut: { model.cutPrompt(source, $0) })
        VStack(spacing: 0) {
            bar
            Divider()
            FollowingScrollView(follow: list.items.count, entries: shown.entries, reveal: reveal,
                                above: conversationRowGap, drawnAs: mode.rawValue,
                                onSeesEnd: { seesEnd = $0 },
                                onNearStart: loadEarlierAhead) {
                VStack(alignment: .leading, spacing: 14) {
                    LazyVStack(alignment: .leading, spacing: conversationRowGap) {
                        if list.more { ConversationEarlierButton(source: source, list: list, ready: ready) }
                        ForEach(Array(shown.drawn.enumerated()), id: \.element.id) { index, drawn in
                            let row = drawn.row
                            ConversationPlacedRow(row: drawn, above: index > 0 ? shown.drawn[index - 1] : nil,
                                                  space: drawn.joinsAbove ? 0 : conversationRowGap) {
                                ConversationRowView(row: row, live: shown.live,
                                                    open: opened.contains(row.id) || shut.contains(row.id), next: false,
                                                    stoppedAfter: shown.stopped[row.id], preview: nil,
                                                    actions: actions)
                                    .equatable()
                            }
                            .id(row.id)
                            .tracked(row.id, at: conversationRowGap, by: top)
                        }
                    }
                    if list.loaded { status }
                    if let error = list.error {
                        Text(error).font(.footnote).foregroundStyle(.red)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, conversationRowGap)
                .frame(maxWidth: 680)
                .frame(maxWidth: .infinity)
            }
            .modifier(ConversationViewLayer(shown: shown, top: top, seesEnd: seesEnd,
                                            opened: $opened, shut: $shut, reveal: $reveal))
            .overlay {
                if !list.loaded, list.error == nil, ready { ConversationLoading() }
            }
        }
        .background(surface)
        .task(id: "\(source.key)|\(ready)") {
            guard ready else { return }
            await model.conversations.follow(source)
        }
    }

    private var bar: some View {
        HStack(spacing: 10) {
            Button(action: onBack) {
                Label("main", systemImage: "chevron.left")
                    .font(.footnote.weight(.semibold))
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .controlSize(.small)
            .tint(.primary)
            .accessibilityLabel("Back to main")
            VStack(alignment: .leading, spacing: 1) {
                Text(agent.name).font(.subheadline.weight(.semibold)).lineLimit(1)
                if working {
                    TimelineView(.periodic(from: .now, by: 1)) { context in meta(at: context.date) }
                } else {
                    meta(at: .now)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
    }

    private func meta(at date: Date) -> some View {
        Text(agent.tool.agentMeta(since: agent.at, running: working, at: date))
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(1)
    }

    /// Before the reader gets to the start, once for each first entry: after a
    /// failure, Show Earlier asks again.
    private func loadEarlierAhead() {
        let list = model.conversations.list(source.key)
        guard ready, list.more, !list.loadingEarlier, let first = list.items.first?.id,
              askedBefore != first else { return }
        askedBefore = first
        Task { await model.conversations.loadEarlier(source) }
    }

    /// What it's at while it works, or how it ended.
    @ViewBuilder
    private var status: some View {
        switch agent.state {
        case .working:
            HStack(spacing: 6) {
                ProgressView().controlSize(.mini)
                Text("Working").fontWeight(.semibold)
                if let now = agent.tool.agent?.now, !now.isEmpty {
                    Text(now).font(.system(.footnote, design: .monospaced)).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            .font(.subheadline)
        case .back:
            Label(backLine, systemImage: "checkmark")
                .font(.subheadline)
                .foregroundStyle(.green)
        case .failed:
            Label(agent.tool.note.isEmpty ? "Failed" : "Failed · \(agent.tool.note)", systemImage: "xmark")
                .font(.subheadline)
                .foregroundStyle(.red)
        case .stopped:
            Label(ConversationAgentsTray.step(agent), systemImage: "minus")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    private var backLine: String {
        let time = agent.tool.agent?.tookText.map { "Back after \($0)" } ?? "Back"
        let steps = agent.tool.agent?.steps.map { conversationCount($0, "step", "steps") }
        let report = ConversationAgentsTray.hasReported(agent.tool) ? "its report went to \(main)" : nil
        return [time, steps, report].compactMap { $0 }.joined(separator: " · ")
    }
}
