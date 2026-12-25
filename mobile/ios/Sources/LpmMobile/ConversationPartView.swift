import SwiftUI

/// What a tool call was given or returned, under its line: words, code or output,
/// or a diff, under the file it's of when that's `file`. A long one stops at
/// `foldedLines`, fading out, and opens full screen; with `tail`, a command's
/// output, it shows its last lines instead, where it says how it went.
struct ConversationPartView: View {
    let part: ConversationPart
    /// The file's extension, for the full screen diff's syntax colours.
    var ext = ""
    /// An edit's file, heading its change with its name and the way to it.
    var file: ConversationDiffFile?
    var onOpenPath: (String) -> Void = { _ in }
    private let lines: [String]
    @Environment(\.colorScheme) private var scheme
    /// The diff parsed for the full screen, with the text it's of.
    @State private var parsed: (text: String, diff: ParsedDiff)?
    @State private var full = false
    /// The lines a long one stops at.
    private let foldedLines: Int
    private let tail: Bool

    static let fold = 24

    /// How many lines of `part` it leaves out until they're asked for.
    static func foldedAway(_ part: ConversationPart) -> Int {
        part.style == .markdown ? 0 : max(0, part.text.components(separatedBy: "\n").count - fold)
    }

    init(part: ConversationPart, ext: String = "", fold: Int = Self.fold, tail: Bool = false,
         file: ConversationDiffFile? = nil, onOpenPath: @escaping (String) -> Void = { _ in }) {
        self.part = part
        self.ext = ext
        self.file = file
        self.onOpenPath = onOpenPath
        foldedLines = fold
        self.tail = tail
        lines = part.text.components(separatedBy: "\n")
    }

    private var folds: Bool { part.style != .markdown && lines.count > foldedLines }
    private var shown: String {
        guard folds else { return part.text }
        return (tail ? lines.suffix(foldedLines) : lines.prefix(foldedLines)).joined(separator: "\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !part.label.isEmpty {
                HStack(spacing: 8) {
                    Text(part.label)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer(minLength: 8)
                    if part.style != .markdown {
                        CopyIconButton(text: part.text, label: "Copy \(part.label)",
                                       size: CGSize(width: 28, height: 28), font: .caption)
                            .padding(.vertical, -6)
                    }
                }
            }
            if folds, tail { showAll }
            if part.style == .markdown {
                MarkdownText(part.text)
            } else {
                box
            }
            if folds, !tail { showAll }
        }
        // Parsed only for the full screen it feeds, once that opens.
        .task(id: full && part.style == .diff ? part.text : nil) {
            guard full, part.style == .diff, parsed?.text != part.text else { return }
            let text = part.text
            let diff = await ParsedDiff.load(text, ext: ext)
            parsed = (text, diff)
        }
        .sheet(isPresented: $full) {
            ConversationOutputSheet(part: part, lines: lines, diff: diff, tail: tail)
        }
    }

    private var showAll: some View {
        Button { full = true } label: {
            Label("Show All \(lines.count) Lines", systemImage: "arrow.up.left.and.arrow.down.right")
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(.secondary)
        .buttonStyle(.plain)
    }

    private var diff: ParsedDiff? {
        guard let parsed, parsed.text == part.text, !parsed.diff.blocks.isEmpty else { return nil }
        return parsed.diff
    }

    private var box: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let file {
                ConversationDiffHeader(file: file, onOpenPath: onOpenPath)
                ConversationHairline()
            }
            if part.style == .diff {
                ConversationFoldedDiff(text: shown)
            } else {
                Text(shown)
                    .font(.system(.footnote, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(8)
            }
        }
        .background(scheme == .dark ? Color.black.opacity(0.28) : Color.primary.opacity(0.05),
                    in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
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
