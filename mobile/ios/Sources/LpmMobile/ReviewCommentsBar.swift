import SwiftUI

/// Over the changes while there are comments on them: how many, and the way to send
/// them all to one of the project's agents as one message.
struct ReviewCommentsBar: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    let project: String
    /// The tab the changes were opened from, which the comments go to first.
    let from: String?
    let onSend: (TerminalInfo) -> Void

    private var comments: [ReviewComment] { model.reviewComments.all(project) }
    /// Only tabs whose agent still runs: in a shell the message would run as a command.
    private var agents: [TerminalInfo] {
        (model.terminals[project] ?? []).filter { !$0.cli.isEmpty && model.endedTerminals[$0.id] == nil }
    }
    private var target: TerminalInfo? {
        agents.first { $0.id == model.reviewComments.lastSentTo[project] }
            ?? agents.first { $0.id == from } ?? agents.first
    }

    var body: some View {
        if !comments.isEmpty {
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
            layout {
                summary
                HStack(spacing: 4) {
                    if let target {
                        Button { onSend(target) } label: {
                            Text("Send to \(name(target))").fontWeight(.semibold).lineLimit(1)
                        }
                        .buttonStyle(.borderedProminent)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                    }
                    menu
                }
                .layoutPriority(1)
            }
            .padding(.leading, 12)
            .padding(.vertical, 4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .panelBackground()
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 4)
            .background(.bar)
        }
    }

    /// The agent they go to asks something, so they'd wait in its message box.
    private var waits: Bool { target.map(model.waitsOnYou) ?? false }

    private var summary: some View {
        HStack(spacing: 8) {
            Image(systemName: "text.bubble.fill")
                .font(.footnote)
                .foregroundStyle(.orange)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                Text(comments.count == 1 ? "1 comment" : "\(comments.count) comments")
                    .font(.subheadline.weight(.medium))
                    .monospacedDigit()
                if waits {
                    Text("Waiting for your answer")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else if target == nil {
                    Text("Start an agent to send \(comments.count == 1 ? "it" : "them") to")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .fixedSize(horizontal: !typeSize.isAccessibilitySize && !waits, vertical: true)
            if !typeSize.isAccessibilitySize { Spacer(minLength: 4) }
        }
    }

    private var menu: some View {
        Menu {
            if agents.count > 1 {
                Section("Send to") {
                    ForEach(agents) { agent in
                        Button { onSend(agent) } label: {
                            Text(agent.title)
                            if model.waitsOnYou(agent) { Text("Waiting for your answer") }
                        }
                    }
                }
            }
            Button {
                UIPasteboard.general.string = ReviewComment.prompt(comments)
                Haptics.success()
            } label: {
                Label("Copy as Prompt", systemImage: "doc.on.doc")
            }
            Button(role: .destructive) {
                withAnimation { model.reviewComments.clear(project) }
            } label: {
                Label("Discard Comments", systemImage: "trash")
            }
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Color.secondary)
                .frame(width: 44, height: 36)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("More ways to send")
    }

    /// "Claude" while only one tab runs it, else the tab's own name.
    private func name(_ tab: TerminalInfo) -> String {
        agents.filter { $0.cli == tab.cli }.count == 1 ? providerMeta(tab.cli).short : tab.label
    }
}
