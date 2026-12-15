import SwiftUI

/// One thing the agent did, on a line of a steps card that opens to what it was
/// given and what came back. Equatable, so a call that changed leaves the card's
/// other lines as they are.
struct ConversationToolRow: View, Equatable {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.plainSteps) private var plain
    @Environment(\.detailedChat) private var detailed
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    let live: Bool
    /// Inside an opened run of calls, which is the line around it.
    var nested = false
    let onOpenPath: (String) -> Void
    /// It's the newest edit in the turn the agent is on: its diff shows under it.
    var previews = false
    var onReview: (String?) -> Void = { _ in }
    /// The thought that came with it, at its line's end in the compact chat.
    var thought: ConversationTool?

    /// A command the agent is still running, timed and followed under its line.
    private var command: Bool { live && tool.state == .running && tool.what == "run" }

    static func == (a: Self, b: Self) -> Bool {
        a.item == b.item && a.tool == b.tool && a.live == b.live && a.previews == b.previews
            && a.nested == b.nested && a.source == b.source && a.thought == b.thought
    }

    var body: some View {
        // Under the line's words, which a plain line has no padding before.
        let flush = nested || plain
        VStack(alignment: .leading, spacing: 0) {
            stepLine
            if command && (!tool.command.isEmpty || tool.tail?.isEmpty == false) {
                ConversationStepTail(command: tool.command, lines: tool.tail ?? [])
                    .padding(.leading, flush ? 14 : 24)
                    .padding(.trailing, flush ? 0 : 10)
                    .padding(.bottom, 8)
            }
        }
        .contextMenu {
            ConversationStepMenu(source: source, item: item, tool: tool, spoken: spoken, onOpenPath: onOpenPath)
        }
    }

    private var stepLine: some View {
        let opens = detailed && tool.showsDiff
        return ConversationStepLine(state: tool.state, running: tool.state == .running && live, retried: tool.retried,
                                    spoken: spoken, nested: nested, thought: thought, link: link, opens: opens) { expanded in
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
            ConversationToolDetail(source: source, item: item, tool: tool,
                                   file: ConversationDiffFile(source.project, tool), calm: opens,
                                   onOpenPath: onOpenPath)
        } folded: {
            if previews {
                ConversationEditPreview(source: source, item: item, path: tool.path, onReview: onReview)
            }
        }
    }

    private var link: ConversationStepLink? {
        URL(string: tool.link).map { ConversationStepLink(url: $0, name: tool.subject) }
    }

    /// Left running by an agent no longer at it.
    private var stopped: Bool { !live && tool.state == .running }
    private var verb: String { stopped && !tool.past.isEmpty ? tool.past : tool.verb }
    private var note: String { stopped ? [tool.note, "stopped"].filter { !$0.isEmpty }.joined(separator: " · ") : tool.note }

    private var words: Text {
        stepWords(verb, subject: tool.subject, code: tool.code, note: note, failed: tool.state == .failed,
                  retried: tool.retried, plain: plain)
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

/// A run of calls on one line, opening to each of them: reads and searches ("Read 3
/// files, searched twice"), or `commands` that are over, the way the terminal shows
/// them ("Ran 6 commands · 1 failed").
struct ConversationCalls: View, Equatable {
    @Environment(\.dynamicTypeSize) private var typeSize
    let source: AnswerSource
    let items: [ConversationItem]
    var commands = false
    let live: Bool
    let onOpenPath: (String) -> Void
    /// The thought that came with them, at the line's end in the compact chat.
    var thought: ConversationTool?

    static func == (a: Self, b: Self) -> Bool {
        a.items == b.items && a.commands == b.commands && a.live == b.live && a.source == b.source
            && a.thought == b.thought
    }

    var body: some View {
        let steps = items.filter { $0.tool?.isThought == false }
        let failed = steps.lazy.filter { $0.tool?.state == .failed && $0.tool?.retried == false }.count
        let retried = steps.lazy.filter { $0.tool?.retried == true }.count
        let lastRunning = steps.last?.tool?.state == .running
        let label = commands ? commandsLabel(items) : lookupsLabel(items, live: live)
        let note = failed > 0 ? "\(failed) failed" : nil
        let tried = retried > 0 ? "\(retried) retried" : nil
        // Failed only when none worked; a failure among calls that did shows in the count.
        let allFailed = failed > 0 && failed == steps.count
        ConversationStepLine(state: allFailed ? .failed : lastRunning ? .running : .done, running: live && lastRunning,
                             spoken: [label, note, tried].compactMap { $0 }.joined(separator: ", "),
                             thought: thought) { _ in
            words(label, failed: note, retried: tried)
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

    /// "Ran 4 commands · 1 failed · 1 retried": failures still open in red, those a
    /// later run of the same command put right in tertiary.
    private func words(_ label: String, failed: String?, retried: String?) -> Text {
        let text = stepWords(label, note: failed ?? "", failed: true)
        guard let retried else { return text }
        return text + Text(" · \(retried)").font(.subheadline).foregroundStyle(.tertiary)
    }
}

/// A step line's words: what was done in the secondary color, what on, and how it
/// went, in red when that's a failure. A `retried` one, a failure a later run of the
/// same step put right, recedes: its subject secondary, the rest tertiary. A `plain`
/// line sits right among the agent's words, so all of it is quieter than they are.
private func stepWords(_ lead: String, subject: String = "", code: Bool = false, note: String,
                       failed: Bool, retried: Bool = false, plain: Bool = false) -> Text {
    var text = Text(lead).foregroundStyle(retried ? .tertiary : .secondary)
    if !subject.isEmpty {
        let words = Text(subject).font(code ? .system(.subheadline, design: .monospaced) : .subheadline)
        text = text + Text(" ") + (retried || plain ? words.foregroundStyle(.secondary) : words)
    }
    if !note.isEmpty {
        let tone: AnyShapeStyle = retried ? AnyShapeStyle(.tertiary)
            : failed ? AnyShapeStyle(Color.red) : AnyShapeStyle(.secondary)
        text = text + Text(" · \(note)").foregroundStyle(tone)
    }
    return text.font(.subheadline)
}

/// What an opened call shows: what it was given, what came back, and its file. An
/// edit's change goes under a header that names its file, which then needs no part
/// or button of its own. It loads when it opens, and once more when the call ends: it
/// has more to show then.
struct ConversationToolDetail: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let item: ConversationItem
    let tool: ConversationTool
    /// An edit's file, to head its change with; nil for any other call.
    var file: ConversationDiffFile?
    /// It opened by itself: it loads once it's been near the screen a moment, so a fast
    /// scroll doesn't ask for each one it passes, and holds the room its diff will take.
    var calm = false
    let onOpenPath: (String) -> Void

    private static let calmWait = Duration.milliseconds(120)
    /// A diff's lines, as many as it shows before the rest is asked for, and their height.
    private var room: CGFloat? {
        guard calm, let added = tool.added, let removed = tool.removed else { return nil }
        return CGFloat(min(24, added + removed)) * 16
    }

    private var path: String { tool.path }

    /// The part an edit's file heads.
    private func change(_ detail: ConversationDetail?) -> Int? {
        guard file != nil, case .parts(let parts) = detail else { return nil }
        return parts.changeIndex
    }

    var body: some View {
        let detail = model.conversations.detail(source, item)
        let change = change(detail)
        VStack(alignment: .leading, spacing: 8) {
            switch detail {
            case .loading, nil:
                ProgressView().controlSize(.small).waitIn()
                    .frame(minHeight: room, alignment: .top)
            case .failed(let error):
                Text(error).font(.footnote).foregroundStyle(.red)
            case .parts(let found):
                let parts = found.reporting(tool.agent?.report ?? "")
                ForEach(Array(parts.enumerated()), id: \.offset) { index, part in
                    if index == change {
                        ConversationPartView(part: part.unlabeled, ext: (path as NSString).pathExtension, file: file,
                                             onOpenPath: onOpenPath)
                    } else if change == nil || part.label != "File" {
                        ConversationPartView(part: part, ext: (path as NSString).pathExtension,
                                             tail: tool.what == "run" && (part.label == "Output" || part.label == "Error"))
                    }
                }
                if parts.isEmpty, path.isEmpty {
                    Text("Nothing more to show.").font(.footnote).foregroundStyle(.secondary)
                }
            }
            if !path.isEmpty, change == nil {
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
        .task(id: tool.state) {
            if calm, detail == nil {
                try? await Task.sleep(for: Self.calmWait)
                guard !Task.isCancelled else { return }
            }
            await model.conversations.loadDetail(source, item)
        }
    }
}
