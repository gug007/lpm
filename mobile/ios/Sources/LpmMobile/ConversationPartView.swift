import SwiftUI

/// What a tool call was given or returned, under its line. A long one stops at
/// `foldedLines`, fading out, and opens full screen.
struct ConversationPartView: View {
    let part: ConversationPart
    /// The file's extension, for a diff's syntax colours.
    var ext = ""
    private let lines: [String]
    @Environment(\.colorScheme) private var scheme
    @State private var parsed: ParsedDiff?
    @State private var full = false
    /// The lines a long one stops at.
    private let foldedLines: Int

    init(part: ConversationPart, ext: String = "", fold: Int = 24) {
        self.part = part
        self.ext = ext
        foldedLines = fold
        lines = part.text.components(separatedBy: "\n")
    }

    private var folds: Bool { part.style != .markdown && lines.count > foldedLines }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !part.label.isEmpty {
                Text(part.label)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            switch part.style {
            case .markdown:
                MarkdownText(part.text)
            case .code:
                code
            case .diff:
                if let parsed, !parsed.blocks.isEmpty {
                    ConversationDiffView(parsed: parsed, limit: folds ? foldedLines : nil)
                        .mask(fade)
                } else {
                    // Until it's parsed, and for one without hunks.
                    code.task(id: part.text) { parsed = await ParsedDiff.load(part.text, ext: ext) }
                }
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
        .sheet(isPresented: $full) {
            ConversationOutputSheet(part: part, lines: lines, diff: parsed.flatMap { $0.blocks.isEmpty ? nil : $0 })
        }
    }

    private var code: some View {
        Text(folds ? lines.prefix(foldedLines).joined(separator: "\n") : part.text)
            .font(.system(.footnote, design: .monospaced))
            .textSelection(.enabled)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(8)
            .background(scheme == .dark ? Color.black.opacity(0.28) : Color.primary.opacity(0.05),
                        in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .mask(fade)
    }

    /// The folded edge fades, so it reads as more below.
    private var fade: LinearGradient {
        LinearGradient(stops: [.init(color: .black, location: folds ? 0.7 : 1),
                               .init(color: .black.opacity(folds ? 0.15 : 1), location: 1)],
                       startPoint: .top, endPoint: .bottom)
    }
}
