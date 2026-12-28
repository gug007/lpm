import SwiftUI

/// A subagent's call: what it was sent to do, how it went, and the start of its
/// report, opening to the same detail a step's line opens to. While it works, how
/// long it has been at it, its steps so far and the newest of them. While the list
/// over the composer shows it, only what it was sent to do and a word for how it stands.
struct ConversationAgentCard: View {
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    let run: ConversationAgentRun
    let live: Bool
    let onOpenPath: (String) -> Void
    @Environment(\.openConversationAgent) private var openAgent
    @Environment(\.listedConversationAgents) private var listed
    @Environment(\.readerToggles) private var readerToggles
    @State private var expanded = false
    @State private var unfolded = false

    private var running: Bool { ConversationAgentsTray.working(tool, live: live) }
    private var title: String { tool.subject.isEmpty ? tool.verb : tool.subject }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            let folds = listed.contains(item.id)
            ConversationCardHeading(icon: "cpu", open: folds ? $unfolded : nil) {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(title).fontWeight(.semibold)
                    if folds {
                        Text("· \(ConversationMark.tone(state: tool.agentState, running: running).word.lowercased())")
                            .foregroundStyle(.secondary)
                            .fixedSize()
                    }
                }
            }
            if !folds || unfolded {
                details
                    .padding(.horizontal, 12)
                    .padding(.bottom, 10)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 12, style: .continuous))
        .contextMenu {
            ConversationStepMenu(source: source, item: item, tool: tool, spoken: spoken, onOpenPath: onOpenPath)
        }
    }

    /// How it's going, what it found and the ways further in, under what it was sent to do.
    @ViewBuilder
    private var details: some View {
        let report = MarkdownText.plainText(run.report).trimmingCharacters(in: .whitespacesAndNewlines)
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                ConversationMark(state: tool.agentState, running: running)
                Group {
                    if running, item.at != nil {
                        TimelineView(.periodic(from: .now, by: 1)) { context in meta(at: context.date) }
                    } else {
                        meta(at: .now)
                    }
                }
                .font(.caption)
                .foregroundStyle(.tertiary)
            }
            .accessibilityElement(children: .combine)
            if running, !run.now.isEmpty {
                Text(run.now)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            if !report.isEmpty {
                Text(report)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(3)
            }
            HStack(spacing: 16) {
                Button {
                    readerToggles.flip($expanded)
                } label: { ConversationLinkLabel(link(report: !report.isEmpty)) }
                .buttonStyle(.plain)
                if let openAgent, tool.agent?.hasChat != false {
                    Button { openAgent(item.id) } label: { ConversationLinkLabel("Open its chat") }
                        .buttonStyle(.plain)
                }
            }
            if expanded {
                ConversationToolDetail(source: source, item: item, tool: tool, onOpenPath: onOpenPath)
            }
        }
    }

    /// "Explore agent · 3m 5s · 31 steps", the time counted up to `date` while it works.
    private func meta(at date: Date) -> Text {
        var text = Text(tool.agentMeta(since: item.at, running: running, at: date))
        if tool.state == .failed, !tool.note.isEmpty {
            text = text + Text(" · \(tool.note)").foregroundStyle(.red)
        }
        return text
    }

    private func link(report: Bool) -> String {
        "\(expanded ? "Hide" : "Show") \(report ? "the full report" : "details")"
    }

    private var spoken: String {
        [title, tool.note.isEmpty ? nil : tool.note].compactMap { $0 }.joined(separator: ", ")
    }
}

/// A link's words under an agent's card or row.
struct ConversationLinkLabel: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(.blue)
            .frame(minHeight: 24)
            .contentShape(Rectangle())
    }
}
