import SwiftUI

/// One subagent among those sent off together: what it was asked, its kind, and while
/// it works the step it's on, once it's back how many it took, with its time at the
/// end and the first thing it reports under it. It opens to what it was asked and what
/// it found.
struct ConversationAgentRow: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    let live: Bool
    let onOpenPath: (String) -> Void
    @Environment(\.openConversationAgent) private var openAgent

    private var running: Bool { ConversationAgentsTray.working(tool, live: live) }
    private var run: ConversationAgentRun? { tool.agent }
    private var subject: String { tool.subject.isEmpty ? tool.verb : tool.subject }
    /// The step it's on while it works, else how many it took.
    private var doing: String? {
        if running { return run.flatMap { $0.now.isEmpty ? nil : $0.now } }
        return run?.steps.map { conversationCount($0, "step", "steps") }
    }
    private var failedNote: String? { tool.state == .failed && !tool.note.isEmpty ? tool.note : nil }

    var body: some View {
        let kind = run?.kindName
        let doing = doing
        let time = tool.agentTime(since: item.at, running: running)
        ConversationStepLine(state: tool.agentState, running: running,
                             spoken: [subject, kind, doing, failedNote, time].compactMap { $0 }
                                 .joined(separator: ", "), tinted: true) { _ in
            // The subject and the step give way first, so its kind always shows.
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(subject).foregroundStyle(.primary)
                if let kind { Text("· \(kind)").fixedSize().layoutPriority(2) }
                if let doing {
                    Text("· ") + Text(doing).font(running ? .system(.footnote, design: .monospaced) : .subheadline)
                }
                if let failedNote { Text("· \(failedNote)").foregroundStyle(.red) }
            }
            .font(.subheadline)
            .foregroundStyle(.secondary)
            .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
        } trailing: {
            if running, let at = item.at {
                ConversationStepClock(since: at, font: .caption, style: .tertiary)
                    .layoutPriority(1)
            } else if let time {
                Text(time)
                    .font(.caption)
                    .monospacedDigit()
                    .foregroundStyle(.tertiary)
                    .layoutPriority(1)
            }
        } detail: {
            if let openAgent, tool.agent?.hasChat != false {
                Button { openAgent(item.id) } label: { ConversationLinkLabel("Open its chat") }
                .buttonStyle(.plain)
            }
            ConversationToolDetail(source: source, item: item, tool: tool, onOpenPath: onOpenPath)
        } folded: {
            let found = running ? "" : run?.gist ?? ""
            if !found.isEmpty {
                Text(found)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
                    .padding(.leading, 19)
                    .padding(.top, -6)
            }
        }
    }
}
