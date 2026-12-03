import SwiftUI

/// A subagent's call: what it was sent to do, how it went, and the start of its
/// report, opening to the same detail a step's line opens to. While it works, how
/// long it has been at it, its steps so far and the newest of them.
struct ConversationAgentCard: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    let run: ConversationAgentRun
    let live: Bool
    let onOpenPath: (String) -> Void
    @State private var expanded = false

    private var running: Bool { live && tool.state == .running }
    private var title: String { tool.subject.isEmpty ? tool.verb : tool.subject }

    var body: some View {
        let report = MarkdownText.plainText(run.report).trimmingCharacters(in: .whitespacesAndNewlines)
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Image(systemName: "cpu")
                    .foregroundStyle(.secondary)
                    .accessibilityHidden(true)
                Text(title)
                    .fontWeight(.semibold)
                    .lineLimit(1)
            }
            .font(.subheadline)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                ConversationMark(state: tool.state, running: running)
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
            Button { expanded.toggle() } label: {
                Text(link(report: !report.isEmpty))
                    .font(.caption)
                    .foregroundStyle(.blue)
                    .frame(minHeight: 24)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if expanded {
                ConversationToolDetail(detail: model.conversations.detail(source, item),
                                       path: tool.path, onOpenPath: onOpenPath)
                    .task(id: tool.state) { await model.conversations.loadDetail(source, item) }
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 12, style: .continuous))
        .contextMenu {
            ConversationStepMenu(source: source, item: item, tool: tool, spoken: spoken, onOpenPath: onOpenPath)
        }
    }

    /// "Explore agent · 3m 5s · 31 steps", the time counted up to `date` while it works.
    private func meta(at date: Date) -> Text {
        var parts = [run.kind.isEmpty ? "Agent" : run.kind.prefix(1).uppercased() + run.kind.dropFirst() + " agent"]
        if running, let at = item.at {
            parts.append(formatDuration(max(0, Int(date.timeIntervalSince(at)))))
        } else if running {
            parts.append("Running")
        } else if tool.state == .running {
            parts.append("Stopped")
        } else if let took = run.took {
            parts.append(formatDuration(Int(took.rounded())))
        }
        if let steps = run.steps { parts.append(conversationCount(steps, "step", "steps")) }
        var text = Text(parts.joined(separator: " · "))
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
