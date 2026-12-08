import SwiftUI

/// A dependency-free renderer for the markdown subset lpm documents actually use:
/// ATX headings, bullet and numbered lists, fenced code blocks, thematic breaks,
/// and inline code / bold / italic. Block structure is parsed here; inline spans
/// are handed to Foundation's own markdown parser, so emphasis and escaping match
/// the rest of the platform.
struct MarkdownText: View {
    private let blocks: [MarkdownBlock]
    /// The block being read aloud, if any. Block ids come from the shared parse, so
    /// the reader and the renderer agree on what "this block" means.
    private let speakingBlock: Int?
    /// Given, the block being read aloud is kept in view; a new value brings it back.
    private let follow: Int?
    /// Takes a tap on a block while it's read aloud, by the block's id.
    private let onTapRead: ((Int) -> Void)?
    /// How deep the tint washes what's being read aloud.
    static let speakingOpacity: CGFloat = 0.14
    private let selectable: Bool
    /// Where a code or bold span goes when tapped, for the spans that go somewhere.
    private let link: ((String) -> URL?)?
    /// Opens a terminal with a shell block's commands typed, for its Run in Terminal.
    private let run: ((String) -> Void)?

    /// `labels`: the words are an agent's, whose paragraphs opening "Warning:" are callouts.
    init(_ text: String, speakingBlock: Int? = nil, follow: Int? = nil, onTapRead: ((Int) -> Void)? = nil,
         selectable: Bool = true, link: ((String) -> URL?)? = nil, run: ((String) -> Void)? = nil,
         labels: Bool = false) {
        blocks = MarkdownBlock.parse(text, labels: labels)
        self.speakingBlock = speakingBlock
        self.follow = follow
        self.onTapRead = onTapRead
        self.selectable = selectable
        self.link = link
        self.run = run
    }

    /// The words without their Markdown, a line a block.
    nonisolated static func plainText(_ text: String) -> String {
        MarkdownBlock.parse(text).map { block in
            let words = String(MarkdownInline.render(block.text).characters)
            switch block.kind {
            case .code: return block.text
            case .rule: return ""
            case .listItem(let marker, let depth): return String(repeating: "  ", count: depth) + marker + " " + words
            case .callout(let kind): return kind.label + ": " + words
            case .heading, .paragraph: return words
            }
        }
        .joined(separator: "\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(blocks) { block in
                row(block)
                    .background(highlight(block), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                    .background {
                        if let follow, block.id == speakingBlock {
                            ScrollRevealAnchor(key: "\(block.id)|\(follow)")
                        }
                    }
                    .modifier(TapRead(block: block, onTap: onTapRead))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .modifier(Selectable(on: selectable))
    }

    @ViewBuilder
    private func row(_ block: MarkdownBlock) -> some View {
        switch block.kind {
        case .heading(let level):
            Text(MarkdownInline.render(block.text, link: link))
                .font(Self.headingFont(level))
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, Self.headingSpace(level))
        case .paragraph:
            Text(MarkdownInline.render(block.text, link: link))
                .font(.callout)
                .frame(maxWidth: .infinity, alignment: .leading)
        case .listItem(let marker, let depth):
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Text(marker)
                    .font(.callout.monospacedDigit())
                    .foregroundStyle(.secondary)
                Text(MarkdownInline.render(block.text, link: link))
                    .font(.callout)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.leading, CGFloat(depth) * 16)
        case .callout(let kind):
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: kind.symbol)
                    .font(.footnote)
                    .foregroundStyle(kind.color)
                    .accessibilityHidden(true)
                (Text(kind.label).bold().foregroundColor(kind.color) + Text(" ")
                    + Text(MarkdownInline.render(block.text, link: link)))
                    .font(.callout)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        case .code(let wraps, let language, let file):
            MarkdownCodeBlock(code: block.text, language: language, file: file, wraps: wraps, run: run, link: link,
                              reading: block.id == speakingBlock)
        case .rule:
            Divider().padding(.vertical, 2)
        }
    }

    /// Code blocks paint their own background, so one being read tints itself.
    private func highlight(_ block: MarkdownBlock) -> Color {
        guard block.id == speakingBlock, !block.isCode else { return .clear }
        return Color.accentColor.opacity(Self.speakingOpacity)
    }

    private static func headingFont(_ level: Int) -> Font {
        switch level {
        case 1: return .title2.weight(.bold)
        case 2: return .title3.weight(.semibold)
        case 3: return .headline
        default: return .callout.weight(.semibold)
        }
    }

    /// The room above a heading beyond what's between blocks, so a long answer's
    /// sections stand apart.
    static func headingSpace(_ level: Int) -> CGFloat { level <= 2 ? 14 : level == 3 ? 8 : 4 }
}

// MARK: - Blocks

/// Shared by the renderer and by SpeechText, so a block has one identity whether
/// it is being drawn or spoken.
struct MarkdownBlock: Identifiable {
    enum Kind {
        case heading(Int)
        case paragraph
        case listItem(marker: String, depth: Int)
        /// A note, tip or warning the words call out, its text the words after its kind.
        case callout(CalloutKind)
        /// A fence, with the language and file it names; `wraps` when it has no
        /// language, or a prose one.
        case code(wraps: Bool, language: String, file: CodeFile?)
        case rule
    }

    let id: Int
    let kind: Kind
    let text: String

    var isCode: Bool { if case .code = kind { return true }; return false }

    /// A fence of plain words, with no language or a text one, which reading aloud reads.
    var isPlainText: Bool {
        if case .code(_, let language, _) = kind { return Self.plainTextLanguages.contains(language.lowercased()) }
        return false
    }
}

extension MarkdownBlock {
    /// Single pass over the lines: a fence swallows everything up to its closing
    /// fence, a blank line ends a paragraph, and anything unrecognized is
    /// paragraph text. Soft line breaks inside a paragraph are kept, because
    /// these documents use them as real breaks. A quote that opens with one of
    /// GitHub's alerts, `> [!WARNING]`, is a callout; given `labels`, so is a
    /// paragraph that opens with a kind's name and a colon, as an agent writes one.
    static func parse(_ source: String, labels: Bool = false) -> [MarkdownBlock] {
        var blocks: [MarkdownBlock] = []
        var paragraph: [String] = []
        var quote: [String] = []
        var fenced: [String]?
        var fenceOpening = ""
        var nextId = 0

        func emit(_ kind: Kind, _ text: String) {
            blocks.append(MarkdownBlock(id: nextId, kind: kind, text: text))
            nextId += 1
        }
        func flushParagraph() {
            guard !paragraph.isEmpty else { return }
            let text = paragraph.joined(separator: "\n")
            if labels, let callout = CalloutKind.labeled(text) {
                emit(.callout(callout.kind), callout.text)
            } else {
                emit(.paragraph, text)
            }
            paragraph = []
        }
        func flushQuote() {
            guard let first = quote.first else { return }
            if let alert = CalloutKind.alert(first) {
                flushParagraph()
                let rest = quote.dropFirst().drop { $0.isEmpty }
                let title = alert.title.isEmpty ? [] : ["**\(alert.title)**"]
                emit(.callout(alert.kind), (title + rest).joined(separator: "\n"))
            } else {
                paragraph += quote.map { "> " + $0 }
            }
            quote = []
        }

        for line in source.components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if fenced == nil, trimmed.hasPrefix(">") {
                quote.append(trimmed.dropFirst().trimmingCharacters(in: .whitespaces))
                continue
            }
            if fenced == nil { flushQuote() }
            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") {
                if let open = fenced {
                    emit(codeKind(fenceOpening), open.joined(separator: "\n"))
                    fenced = nil
                } else {
                    flushParagraph()
                    fenced = []
                    fenceOpening = trimmed
                }
                continue
            }
            if fenced != nil {
                fenced?.append(line)
                continue
            }
            if trimmed.isEmpty {
                flushParagraph()
                continue
            }
            if isRule(trimmed) {
                flushParagraph()
                emit(.rule, "")
                continue
            }
            if let heading = heading(trimmed) {
                flushParagraph()
                emit(.heading(heading.level), heading.text)
                continue
            }
            if let item = listItem(line) {
                flushParagraph()
                emit(.listItem(marker: item.marker, depth: item.depth), item.text)
                continue
            }
            paragraph.append(trimmed)
        }

        if let open = fenced { emit(codeKind(fenceOpening), open.joined(separator: "\n")) }
        flushQuote()
        flushParagraph()
        return blocks
    }

    private static let plainTextLanguages: Set<String> = ["", "text", "txt", "plain", "plaintext"]
    private static let proseLanguages = plainTextLanguages.union(["markdown", "md"])

    /// A fence that holds words rather than code, by the language that opens it.
    private static func codeKind(_ opening: String) -> Kind {
        let info = MarkdownCodeInfo.of(opening)
        return .code(wraps: proseLanguages.contains(info.language.lowercased()), language: info.language, file: info.file)
    }

    private static func isRule(_ trimmed: String) -> Bool {
        guard trimmed.count >= 3, let first = trimmed.first,
              first == "-" || first == "*" || first == "_" else { return false }
        return trimmed.allSatisfy { $0 == first }
    }

    private static func heading(_ trimmed: String) -> (level: Int, text: String)? {
        var level = 0
        var rest = Substring(trimmed)
        while rest.first == "#", level < 6 {
            level += 1
            rest = rest.dropFirst()
        }
        guard level > 0, rest.isEmpty || rest.first == " " else { return nil }
        return (level, rest.trimmingCharacters(in: .whitespaces))
    }

    private static func listItem(_ line: String) -> (marker: String, depth: Int, text: String)? {
        let indent = line.prefix { $0 == " " || $0 == "\t" }.count
        let body = line.dropFirst(indent)
        let depth = min(3, indent / 2)

        if let first = body.first, first == "-" || first == "*" || first == "+" {
            let rest = body.dropFirst()
            guard rest.first == " " else { return nil }
            return ("•", depth, rest.trimmingCharacters(in: .whitespaces))
        }

        let digits = body.prefix { $0.isNumber }
        guard !digits.isEmpty else { return nil }
        let afterDigits = body.dropFirst(digits.count)
        guard afterDigits.first == ".", afterDigits.dropFirst().first == " " else { return nil }
        return (String(digits) + ".", depth,
                afterDigits.dropFirst().trimmingCharacters(in: .whitespaces))
    }
}

// MARK: - Inline spans

private enum MarkdownInline {
    /// Emphasis and links are left to SwiftUI's own handling of the parsed
    /// presentation intents; only inline code needs painting, since a code span
    /// carries no font of its own.
    static func render(_ text: String, link: ((String) -> URL?)? = nil) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            allowsExtendedAttributes: true,
            interpretedSyntax: .inlineOnlyPreservingWhitespace,
            failurePolicy: .returnPartiallyParsedIfPossible)
        guard var attributed = try? AttributedString(markdown: text, options: options) else {
            return AttributedString(text)
        }
        let runs = attributed.runs.map { ($0.range, $0.inlinePresentationIntent ?? []) }
        for (range, intent) in runs {
            if intent.contains(.code) {
                attributed[range].font = .system(.callout, design: .monospaced)
                attributed[range].foregroundColor = SwiftUI.Color.accentColor
            }
            // A file a step touched, named in code or bold, opens it.
            if let link, intent.contains(.code) || intent.contains(.stronglyEmphasized),
               let url = link(String(attributed[range].characters)) {
                attributed[range].link = url
                attributed[range].underlineStyle = .single
            }
        }
        return attributed
    }
}

/// While a message is read aloud, a tap on one of its spoken blocks reads on from there.
private struct TapRead: ViewModifier {
    let block: MarkdownBlock
    let onTap: ((Int) -> Void)?

    private var spoken: Bool {
        switch block.kind {
        case .heading, .paragraph, .listItem, .callout: return true
        case .code, .rule: return false
        }
    }

    func body(content: Content) -> some View {
        if let onTap, spoken {
            content.onTapGesture { onTap(block.id) }
        } else {
            content
        }
    }
}

/// Text selection, unless the text answers a long press of its own.
private struct Selectable: ViewModifier {
    let on: Bool

    func body(content: Content) -> some View {
        if on { content.textSelection(.enabled) } else { content }
    }
}
