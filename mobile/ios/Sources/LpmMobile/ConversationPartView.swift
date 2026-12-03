import SwiftUI

/// What a tool call was given or returned, under its line: words, code or output,
/// or a diff, under the file it's of when that's `file`. A long one stops at
/// `foldedLines`, fading out, and opens full screen.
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

    init(part: ConversationPart, ext: String = "", fold: Int = 24, file: ConversationDiffFile? = nil,
         onOpenPath: @escaping (String) -> Void = { _ in }) {
        self.part = part
        self.ext = ext
        self.file = file
        self.onOpenPath = onOpenPath
        foldedLines = fold
        lines = part.text.components(separatedBy: "\n")
    }

    private var folds: Bool { part.style != .markdown && lines.count > foldedLines }
    private var shown: String { folds ? lines.prefix(foldedLines).joined(separator: "\n") : part.text }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !part.label.isEmpty {
                Text(part.label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            if part.style == .markdown {
                MarkdownText(part.text)
            } else {
                box
            }
            if folds {
                Button { full = true } label: {
                    Label("Show All \(lines.count) Lines", systemImage: "arrow.up.left.and.arrow.down.right")
                }
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
                .buttonStyle(.plain)
            }
        }
        // Parsed only for the full screen it feeds, once that opens.
        .task(id: full && part.style == .diff ? part.text : nil) {
            guard full, part.style == .diff, parsed?.text != part.text else { return }
            let text = part.text
            let diff = await ParsedDiff.load(text, ext: ext)
            parsed = (text, diff)
        }
        .sheet(isPresented: $full) {
            ConversationOutputSheet(part: part, lines: lines, diff: diff)
        }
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

    /// The folded edge fades, so it reads as more below.
    private var fade: LinearGradient {
        LinearGradient(stops: [.init(color: .black, location: folds ? 0.7 : 1),
                               .init(color: .black.opacity(folds ? 0.15 : 1), location: 1)],
                       startPoint: .top, endPoint: .bottom)
    }
}
