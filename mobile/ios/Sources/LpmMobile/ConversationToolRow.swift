import SwiftUI

/// One thing the agent did, on a line of a steps card that opens to what it was
/// given and what came back. Equatable, so a call that changed leaves the card's
/// other lines as they are.
struct ConversationToolRow: View, Equatable {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    let live: Bool
    /// Inside an opened run of reads and searches, which is the line around it.
    var nested = false
    let onOpenPath: (String) -> Void
    var onShowTerminal: () -> Void = {}
    /// It's the newest edit in the turn the agent is on: its diff shows under it.
    var previews = false
    var onReview: (String?) -> Void = { _ in }

    /// A command the agent is still running, timed and followed under its line.
    private var command: Bool { live && tool.state == .running && tool.what == "run" }

    static func == (a: Self, b: Self) -> Bool {
        a.item == b.item && a.tool == b.tool && a.live == b.live && a.previews == b.previews
            && a.nested == b.nested && a.source == b.source
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            stepLine
            if command {
                ConversationStepTail(lines: tool.tail ?? [], onShowTerminal: onShowTerminal)
                    .padding(.leading, nested ? 14 : 24)
                    .padding(.trailing, nested ? 0 : 10)
                    .padding(.bottom, 8)
            }
        }
        .contextMenu {
            ConversationStepMenu(source: source, item: item, tool: tool, spoken: spoken, onOpenPath: onOpenPath)
        }
    }

    private var stepLine: some View {
        ConversationStepLine(state: tool.state, running: tool.state == .running && live, spoken: spoken,
                             nested: nested, opens: tool.state == .failed) { expanded in
            words
                // At the largest sizes one line holds only a few letters.
                .lineLimit(expanded ? nil : typeSize.isAccessibilitySize ? 3 : 1)
                .truncationMode(.tail)
            if let added = tool.added, let removed = tool.removed {
                DiffStat(added: added, removed: removed)
                    .font(.footnote)
                    .monospacedDigit()
                    .layoutPriority(1)
            }
            if command, let at = item.at {
                Spacer(minLength: 6)
                ConversationStepClock(since: at)
                    .layoutPriority(1)
            }
        } detail: {
            ConversationToolDetail(detail: model.conversations.detail(source, item),
                                   path: tool.path, onOpenPath: onOpenPath)
                // Once more when the call ends: it has more to show then.
                .task(id: tool.state) { await model.conversations.loadDetail(source, item) }
        } folded: {
            if previews {
                ConversationEditPreview(source: source, item: item, path: tool.path, onReview: onReview)
            }
        }
    }

    /// Left running by an agent no longer at it.
    private var stopped: Bool { !live && tool.state == .running }
    private var verb: String { stopped && !tool.past.isEmpty ? tool.past : tool.verb }
    private var note: String { stopped ? [tool.note, "stopped"].filter { !$0.isEmpty }.joined(separator: " · ") : tool.note }

    private var words: Text {
        var text = Text(verb).foregroundStyle(.secondary)
        if !tool.subject.isEmpty {
            text = text + Text(" ") + Text(tool.subject)
                .font(tool.code ? .system(.subheadline, design: .monospaced) : .subheadline)
        }
        if !note.isEmpty {
            text = text + Text(" · \(note)")
                .foregroundStyle(tool.state == .failed ? Color.red : Color.secondary)
        }
        return text.font(.subheadline)
    }

    private var spoken: String {
        let changes = tool.added.flatMap { added in
            tool.removed.map { "\(added) added, \($0) removed" }
        }
        return [tool.subject.isEmpty ? verb : "\(verb) \(tool.subject)", note.isEmpty ? nil : note,
                changes]
            .compactMap { $0 }
            .joined(separator: ", ")
    }
}

/// A run of reads and searches on one line, opening to each of them.
struct ConversationLookups: View, Equatable {
    @Environment(\.dynamicTypeSize) private var typeSize
    let source: AnswerSource
    let items: [ConversationItem]
    let live: Bool
    let onOpenPath: (String) -> Void

    static func == (a: Self, b: Self) -> Bool { a.items == b.items && a.live == b.live && a.source == b.source }

    private var failed: Bool { items.contains { $0.tool?.state == .failed } }
    private var lastRunning: Bool { items.last { $0.tool?.isThought == false }?.tool?.state == .running }
    private var running: Bool { live && lastRunning }
    private var label: String { lookupsLabel(items, live: live) }

    var body: some View {
        ConversationStepLine(state: failed ? .failed : lastRunning ? .running : .done, running: running,
                             spoken: label) { _ in
            Text(label)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
        } detail: {
            ForEach(items) { item in
                if let tool = item.tool, tool.isThought {
                    ConversationThoughtRow(tool: tool, nested: true)
                } else if let tool = item.tool {
                    ConversationToolRow(source: source, item: item, tool: tool, live: live, nested: true,
                                        onOpenPath: onOpenPath)
                }
            }
        }
    }
}

/// A line of a steps card that opens to more below it, tinted red when it failed,
/// or a call inside an opened line.
private struct ConversationStepLine<Line: View, Detail: View, Folded: View>: View {
    let state: ConversationTool.State
    let running: Bool
    let spoken: String
    var nested = false
    /// Opens itself when this turns true: a step that failed shows why.
    var opens = false
    @ViewBuilder let line: (_ expanded: Bool) -> Line
    @ViewBuilder let detail: () -> Detail
    /// What shows under the line while it's shut.
    @ViewBuilder var folded: () -> Folded
    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { expanded.toggle() } label: {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    ConversationMark(state: state, running: running)
                    line(expanded)
                    Spacer(minLength: 4)
                    ConversationChevron(expanded: expanded)
                }
                .frame(minHeight: 24)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(ConversationMark.tone(state: state, running: running).word), \(spoken)")
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded { detail() } else { folded() }
        }
        .padding(.horizontal, nested ? 0 : 10)
        .padding(.vertical, nested ? 2 : 7)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(nested || state != .failed ? Color.clear : Color.red.opacity(0.06))
        .onChange(of: opens, initial: true) { _, now in
            if now { expanded = true }
        }
    }
}

extension ConversationStepLine where Folded == EmptyView {
    init(state: ConversationTool.State, running: Bool, spoken: String, nested: Bool = false, opens: Bool = false,
         @ViewBuilder line: @escaping (_ expanded: Bool) -> Line, @ViewBuilder detail: @escaping () -> Detail) {
        self.init(state: state, running: running, spoken: spoken, nested: nested, opens: opens, line: line,
                  detail: detail, folded: { EmptyView() })
    }
}

struct ConversationChevron: View {
    let expanded: Bool

    var body: some View {
        Image(systemName: "chevron.right")
            .font(.caption2.weight(.semibold))
            .foregroundStyle(.tertiary)
            .rotationEffect(.degrees(expanded ? 90 : 0))
            .accessibilityHidden(true)
    }
}

/// What an opened call shows: what it was given, what came back, and its file.
struct ConversationToolDetail: View {
    let detail: ConversationDetail?
    let path: String
    let onOpenPath: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            switch detail {
            case .loading, nil:
                ProgressView().controlSize(.small).waitIn()
            case .failed(let error):
                Text(error).font(.footnote).foregroundStyle(.red)
            case .parts(let parts):
                ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                    ConversationPartView(part: part, ext: (path as NSString).pathExtension)
                }
                if parts.isEmpty, path.isEmpty {
                    Text("Nothing more to show.").font(.footnote).foregroundStyle(.secondary)
                }
            }
            if !path.isEmpty {
                Button { onOpenPath(path) } label: {
                    Label("Open File", systemImage: "doc.text")
                }
                .font(.footnote.weight(.semibold))
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .controlSize(.small)
                .tint(.primary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
