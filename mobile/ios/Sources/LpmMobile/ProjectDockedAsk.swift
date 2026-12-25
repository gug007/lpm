import SwiftUI

/// A docked question, whole or in one line, on a card floating over the list. An agent
/// whose question can't be read, as on another machine, still says who is waiting.
struct ProjectDockedAsk: View {
    @Environment(AppModel.self) private var model
    let dock: AskDock
    /// The tallest it may be.
    let most: CGFloat
    /// Brings the ask's own row into view.
    let show: () -> Void
    let next: () -> Void
    let fold: () -> Void
    let unfold: () -> Void
    /// Opens the agent's tab.
    let open: () -> Void
    @State private var headerHeight: CGFloat = 0
    @State private var cardHeight: CGFloat = 0
    /// Taps on the answers wait a moment after the question turns up, unfolds or
    /// changes: it can land right under a finger meant for the row it covers.
    @State private var settled = false

    private static let settle: Duration = .milliseconds(500)
    private static let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)

    private var ask: ProjectAsk { dock.ask }
    private var readable: Bool { ask.machine == nil && model.agentDialogs.available }
    private var read: AgentDialogRead? {
        guard readable, let read = model.agentDialogs.read(terminal: ask.terminal, key: ask.agent.id),
              read.dialog?.mcpForm == nil else { return nil }
        return read
    }

    var body: some View {
        let read = read
        VStack(spacing: 0) {
            if dock.open {
                ProjectAskDockHeader(dock: dock, show: show, next: next, fold: fold, open: open)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { headerHeight = $0 }
                if let read, let dialog = read.dialog {
                    ScrollView {
                        AgentAskCard(read: read, dialog: dialog, agent: providerMeta(ask.agent.provider).short, open: open)
                            .environment(\.askRoom, min(AskCardLayout.listRoom, most - headerHeight - 10))
                            .padding(.horizontal, 10)
                            .padding(.bottom, 10)
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { cardHeight = $0 }
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .frame(height: min(cardHeight, max(most - headerHeight, 0)))
                    .allowsHitTesting(settled)
                }
            } else {
                ProjectAskDockStrip(dock: dock, question: read?.dialog?.question, unfold: unfold)
            }
        }
        .background(Color(.secondarySystemGroupedBackground), in: Self.shape)
        .clipShape(Self.shape)
        .overlay { Self.shape.strokeBorder(Color(.separator).opacity(0.5), lineWidth: 0.5) }
        .contentShape(Self.shape)
        .shadow(color: .black.opacity(0.18), radius: 14, y: 4)
        .frame(maxWidth: 680)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(dock.end == .above ? "Waiting for you, further up" : "Waiting for you, further down")
        .task(id: "\(ask.id)|\(ask.agent.since ?? 0)") {
            guard readable else { return }
            await model.agentDialogs.follow(project: ask.project, terminal: ask.terminal, key: ask.agent.id)
        }
        .task(id: "\(dock.open)|\(read?.dialog?.question ?? "")") {
            settled = false
            try? await Task.sleep(for: Self.settle)
            if !Task.isCancelled { settled = true }
        }
    }
}

/// Who a docked question comes from: its project, with the way to it, and its agent's
/// row, laid out as they are in the list.
private struct ProjectAskDockHeader: View {
    let dock: AskDock
    let show: () -> Void
    let next: () -> Void
    let fold: () -> Void
    let open: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                Button(action: show) {
                    HStack(spacing: 8) {
                        AskDockArrow(end: dock.end)
                        Text(dock.ask.label).lineLimit(1)
                        Spacer(minLength: 4)
                    }
                    .frame(maxHeight: .infinity)
                    .contentShape(Rectangle())
                }
                .accessibilityLabel("Show \(dock.ask.label) in the list")
                if dock.count > 1 {
                    Button(action: next) {
                        HStack(spacing: 3) {
                            Text("\(dock.index + 1) of \(dock.count)").monospacedDigit()
                            Image(systemName: "chevron.right").font(.caption2.weight(.semibold))
                        }
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 8)
                        .frame(maxHeight: .infinity)
                        .contentShape(Rectangle())
                    }
                    .accessibilityLabel("\(dock.index + 1) of \(dock.count) waiting, show the next")
                }
                Button(action: fold) {
                    Image(systemName: "minus")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 44)
                        .frame(maxHeight: .infinity)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Fold to one line")
            }
            .frame(height: 44)
            .padding(.leading, 10)
            Button(action: open) {
                ProjectTerminalRow(row: dock.ask.agent)
            }
        }
        .buttonStyle(.plain)
    }
}

/// A docked question folded away: who waits and on what, a tap from the whole of it.
private struct ProjectAskDockStrip: View {
    let dock: AskDock
    let question: String?
    let unfold: () -> Void

    var body: some View {
        Button(action: unfold) {
            HStack(spacing: 8) {
                AskDockArrow(end: dock.end)
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Text(dock.ask.label).fontWeight(.medium)
                        Text("needs you").foregroundStyle(AgentState.needsYou.tint).layoutPriority(1)
                    }
                    .font(.subheadline)
                    if let question, !question.isEmpty {
                        Text(question).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .lineLimit(1)
                Spacer(minLength: 4)
                Group {
                    if dock.count > 1 {
                        Text("+\(dock.count - 1)").monospacedDigit()
                            .accessibilityLabel("\(dock.count - 1) more waiting")
                    } else if let since = dock.ask.agent.since {
                        ElapsedText(since: since, until: dock.ask.agent.until)
                    }
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
            }
            .padding(.leading, 10)
            .padding(.trailing, 14)
            .padding(.vertical, 8)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows the whole question")
    }
}

private struct AskDockArrow: View {
    let end: ListEnd

    var body: some View {
        Image(systemName: end == .above ? "arrow.up" : "arrow.down")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(AgentState.needsYou.tint)
            .frame(width: 14)
            .accessibilityHidden(true)
    }
}
