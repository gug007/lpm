import SwiftUI

/// A dependency-free renderer for the markdown subset lpm documents actually use:
/// ATX headings, bullet, numbered and task lists, quotes, pipe tables, fenced code
/// blocks, thematic breaks, and inline code / bold / italic. Block structure is parsed here; inline spans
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
            case .table(let table):
                return ([table.header] + table.rows)
                    .map { $0.map { String(MarkdownInline.render($0).characters) }.joined(separator: "\t") }
                    .joined(separator: "\n")
            case .heading, .paragraph, .quote: return words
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
                if let done = MarkdownBlock.task(marker) {
                    Image(systemName: done ? "checkmark.square.fill" : "square")
                        .font(.callout)
                        .foregroundStyle(done ? Color.accentColor : .secondary)
                        .accessibilityLabel(done ? "Done" : "Not done")
                } else {
                    Text(marker)
                        .font(.callout.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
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
        case .quote:
            Text(MarkdownInline.render(block.text, link: link))
                .font(.callout)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .modifier(MarkdownQuoteBar())
        case .table(let table):
            MarkdownTableView(table: table, link: link)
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
        /// A quote that's no alert, its words set off by a bar.
        case quote
        /// A pipe table, its text the lines it was written in.
        case table(MarkdownTable)
        /// A fence, with the language and file it names; `wraps` when it has no
        /// language, or a prose one.
        case code(wraps: Bool, language: String, file: CodeFile?)
        case rule
    }

    let id: Int
    let kind: Kind
    let text: String

    var isCode: Bool { if case .code = kind { return true }; return false }

    /// The markers of a task list's items, `- [x]` and `- [ ]`.
    static let doneMarker = "☑"
    static let openMarker = "☐"

    /// Whether a list item's marker is a ticked task, an open one, or no task's.
    static func task(_ marker: String) -> Bool? {
        marker == doneMarker ? true : marker == openMarker ? false : nil
    }

    /// A fence of plain words, with no language or a text one, which reading aloud reads.
    var isPlainText: Bool {
        if case .code(_, let language, _) = kind { return Self.isPlainText(language) }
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
    /// A paragraph's line followed by a delimiter row opens a table, which runs
    /// while lines have cells. An indented line under a list item, or an indented
    /// paragraph a blank line below it, goes on with the item.
    static func parse(_ source: String, labels: Bool = false) -> [MarkdownBlock] {
        var blocks: [MarkdownBlock] = []
        var paragraph: [String] = []
        var quote: [String] = []
        var fenced: [String]?
        var fenceOpening = ""
        var fenceMarks = ""
        var fenceIndent = ""
        var itemColumn = 0
        var afterBlank = false
        /// What joins the paragraph to the list item it goes on with.
        var joint: String?
        var table: (rows: MarkdownTable, lines: [String])?
        var nextId = 0

        func emit(_ kind: Kind, _ text: String) {
            blocks.append(MarkdownBlock(id: nextId, kind: kind, text: text))
            nextId += 1
        }
        func flushParagraph() {
            defer {
                paragraph = []
                joint = nil
            }
            guard !paragraph.isEmpty else { return }
            let text = paragraph.joined(separator: "\n")
            if let joint, let item = blocks.popLast() {
                let whole = item.text.isEmpty ? text : item.text + joint + text
                blocks.append(MarkdownBlock(id: item.id, kind: item.kind, text: whole))
            } else if labels, let callout = CalloutKind.labeled(text) {
                emit(.callout(callout.kind), callout.text)
            } else {
                emit(.paragraph, text)
            }
        }
        func flushQuote() {
            guard let first = quote.first else { return }
            flushParagraph()
            if let alert = CalloutKind.alert(first) {
                let rest = quote.dropFirst().drop { $0.isEmpty }
                let title = alert.title.isEmpty ? [] : ["**\(alert.title)**"]
                emit(.callout(alert.kind), (title + rest).joined(separator: "\n"))
            } else {
                emit(.quote, quote.joined(separator: "\n").trimmingCharacters(in: .newlines))
            }
            quote = []
        }
        func flushTable() {
            guard let open = table else { return }
            emit(.table(open.rows), open.lines.joined(separator: "\n"))
            table = nil
        }

        for line in source.components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if var open = table {
                if open.rows.add(trimmed) {
                    open.lines.append(trimmed)
                    table = open
                    continue
                }
                flushTable()
            }
            if fenced == nil, trimmed.hasPrefix(">") {
                quote.append(trimmed.dropFirst().trimmingCharacters(in: .whitespaces))
                continue
            }
            if fenced == nil { flushQuote() }
            if let open = fenced {
                if MarkdownFence.closes(trimmed, fenceMarks) {
                    emit(codeKind(fenceOpening), open.joined(separator: "\n"))
                    fenced = nil
                } else {
                    fenced?.append(String(line.dropFirst(line.commonPrefix(with: fenceIndent).count)))
                }
                continue
            }
            if let marks = MarkdownFence.marks(trimmed) {
                flushParagraph()
                fenced = []
                fenceOpening = trimmed
                fenceMarks = marks
                fenceIndent = String(indent(line))
                continue
            }
            if trimmed.isEmpty {
                flushParagraph()
                afterBlank = true
                continue
            }
            if let header = paragraph.last, let opened = MarkdownTable.opening(header: header, delimiter: trimmed) {
                paragraph.removeLast()
                flushParagraph()
                table = (opened, [header, trimmed])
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
                itemColumn = item.column
                afterBlank = false
                continue
            }
            if paragraph.isEmpty, case .listItem? = blocks.last?.kind,
               indent(line).count >= (afterBlank ? itemColumn : 1) {
                joint = afterBlank ? "\n\n" : "\n"
            }
            paragraph.append(trimmed)
        }

        if let open = fenced { emit(codeKind(fenceOpening), open.joined(separator: "\n")) }
        flushTable()
        flushQuote()
        flushParagraph()
        return blocks
    }

    private static let plainTextLanguages: Set<String> = ["", "text", "txt", "plain", "plaintext"]
    private static let proseLanguages = plainTextLanguages.union(["markdown", "md"])

    static func isPlainText(_ language: String) -> Bool { plainTextLanguages.contains(language.lowercased()) }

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

    private static func indent(_ line: String) -> Substring { line.prefix { $0 == " " || $0 == "\t" } }

    /// `column` is where its words start.
    private static func listItem(_ line: String) -> (marker: String, depth: Int, column: Int, text: String)? {
        let indent = Self.indent(line).count
        let body = line.dropFirst(indent)
        let depth = min(3, indent / 2)

        if let first = body.first, first == "-" || first == "*" || first == "+" {
            let rest = body.dropFirst()
            guard rest.first == " " else { return nil }
            let text = rest.trimmingCharacters(in: .whitespaces)
            for (box, marker) in [("[ ]", openMarker), ("[x]", doneMarker), ("[X]", doneMarker)]
                where text == box || text.hasPrefix(box + " ") {
                return (marker, depth, indent + 2, text.dropFirst(box.count).trimmingCharacters(in: .whitespaces))
            }
            return ("•", depth, indent + 2, text)
        }

        let digits = body.prefix { $0.isNumber }
        guard !digits.isEmpty else { return nil }
        let afterDigits = body.dropFirst(digits.count)
        guard afterDigits.first == ".", afterDigits.dropFirst().first == " " else { return nil }
        return (String(digits) + ".", depth, indent + digits.count + 2,
                afterDigits.dropFirst().trimmingCharacters(in: .whitespaces))
    }
}

// MARK: - Reading taps

/// While a message is read aloud, a tap on one of its spoken blocks reads on from there.
private struct TapRead: ViewModifier {
    let block: MarkdownBlock
    let onTap: ((Int) -> Void)?

    private var spoken: Bool {
        switch block.kind {
        case .heading, .paragraph, .listItem, .callout, .quote, .table: return true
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
