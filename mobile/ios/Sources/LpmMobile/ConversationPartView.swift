import SwiftUI

/// What a tool call was given or returned, under its line: words, code or output,
/// or a diff, under the file it's of when that's `file`. A long one stops at
/// `foldedLines`, fading out, and opens full screen; with `tail`, a command's
/// output, it shows its last lines instead, where it says how it went. One that's cut
/// says how much is missing, and `rest` reads it.
struct ConversationPartView: View {
    let part: ConversationPart
    /// The file's extension, for the full screen diff's syntax colours.
    var ext = ""
    /// An edit's file, heading its change with its name and the way to it.
    var file: ConversationDiffFile?
    var onOpenPath: (String) -> Void = { _ in }
    var rest: ConversationPartRest?
    /// What it's under already says what it is, so its label goes and Copy sits in its box.
    var titled = false
    /// A command the agent asks to run.
    var command = false
    @Environment(\.readerToggles) private var readerToggles
    /// The diff parsed for the full screen, with the text it's of.
    @State private var parsed: (text: String, diff: ParsedDiff)?
    @State private var full = false
    /// The lines a long one stops at.
    private let foldedLines: Int
    private let tail: Bool

    static let fold = 24

    /// How many lines of `part` it leaves out until they're asked for.
    static func foldedAway(_ part: ConversationPart) -> Int {
        part.style == .markdown ? 0 : max(0, part.lines.count - fold)
    }

    init(part: ConversationPart, ext: String = "", fold: Int = Self.fold, tail: Bool = false,
         file: ConversationDiffFile? = nil, rest: ConversationPartRest? = nil, titled: Bool = false,
         command: Bool = false, onOpenPath: @escaping (String) -> Void = { _ in }) {
        self.part = part
        self.rest = rest
        self.titled = titled
        self.command = command
        self.ext = ext
        self.file = file
        self.onOpenPath = onOpenPath
        foldedLines = fold
        self.tail = tail
    }

    private var held: String { part.held }
    private var lines: [String] { part.lines }
    private var bare: Bool { titled && part.style != .markdown }
    private var folds: Bool { part.style != .markdown && lines.count > foldedLines }
    private var shown: String {
        guard folds else { return held }
        return (tail ? lines.suffix(foldedLines) : lines.prefix(foldedLines)).joined(separator: "\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !part.label.isEmpty, !bare {
                HStack(spacing: 8) {
                    Text(part.label)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer(minLength: 8)
                    if part.style != .markdown {
                        HStack(spacing: 0) {
                            if file == nil, part.offersWrap { CodeWrapButton() }
                            ConversationPartCopy(part: part, read: rest?.read)
                        }
                        .padding(.vertical, -6)
                    }
                }
            }
            if part.earlier > 0 { cut }
            if folds, tail { showAll }
            if part.style == .markdown {
                MarkdownText(held)
            } else {
                box
            }
            if folds, !tail { showAll }
            if part.earlier == 0 { cut }
        }
        // Parsed only for the full screen it feeds, once that opens.
        .task(id: full && part.style == .diff ? held : nil) {
            guard full, part.style == .diff, parsed?.text != held else { return }
            let text = held
            let diff = await ParsedDiff.load(text, ext: ext)
            parsed = (text, diff)
        }
        .sheet(isPresented: $full) {
            ConversationOutputSheet(part: part, lines: lines, diff: diff, tail: tail, rest: rest)
        }
    }

    @ViewBuilder
    private var cut: some View {
        if let missing = part.missing {
            // Words go on where they are; the rest opens over the chat.
            let inPlace = part.style == .markdown
            ConversationPartCut(missing: missing, load: rest?.show,
                                onAsk: { if inPlace { readerToggles(opens: true) } },
                                onLoaded: { if inPlace { readerToggles.filled() } else { full = true } })
        }
    }

    /// What's asked for is only the lines the phone has, when it's cut.
    private var showAllWords: String {
        guard part.isCut else { return "Show All \(lines.count) Lines" }
        let hidden = lines.count - foldedLines
        return "Show \(hidden) \(tail ? "Earlier" : "More") \(hidden == 1 ? "Line" : "Lines")"
    }

    private var showAll: some View {
        Button { full = true } label: {
            Label(showAllWords, systemImage: "arrow.up.left.and.arrow.down.right")
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(.secondary)
        .buttonStyle(.plain)
    }

    private var diff: ParsedDiff? {
        guard let parsed, parsed.text == held, !parsed.diff.blocks.isEmpty else { return nil }
        return parsed.diff
    }

    private var box: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let file {
                ConversationDiffHeader(file: file, wraps: part.offersWrap,
                                       changedAt: { [part].changedLine }, onOpenPath: onOpenPath)
                ConversationHairline()
            }
            HStack(alignment: .top, spacing: 0) {
                if part.style == .diff {
                    ConversationFoldedDiff(text: shown)
                } else {
                    (command ? Text(CommandRisk.tinted(shown)) : Text(shown))
                        .font(.system(.footnote, design: .monospaced))
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(8)
                }
                if bare, !part.label.isEmpty {
                    ConversationPartCopy(part: part, read: rest?.read)
                        .padding(.top, 2)
                        .padding(.trailing, 2)
                }
            }
        }
        .modifier(CodeBox())
        .mask(fade)
    }

    /// The folded edge fades, so it reads as more below, or above when it's the end that shows.
    private var fade: LinearGradient {
        let stops: [Gradient.Stop] = !folds ? [.init(color: .black, location: 0), .init(color: .black, location: 1)]
            : tail ? [.init(color: .black.opacity(0.15), location: 0), .init(color: .black, location: 0.3)]
            : [.init(color: .black, location: 0.7), .init(color: .black.opacity(0.15), location: 1)]
        return LinearGradient(stops: stops, startPoint: .top, endPoint: .bottom)
    }
}
