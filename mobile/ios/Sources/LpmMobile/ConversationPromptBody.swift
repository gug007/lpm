import SwiftUI

/// What a sent prompt's body does with what it names.
struct ConversationPromptLinks {
    var files = ConversationFileLinks(files: [])
    var onOpenPath: ((String) -> Void)?
    /// Where the reply lines quoted in this prompt came from is looked for.
    var quotes: ConversationQuoteLookup?
    var onShowItem: ((String) -> Void)?
}

/// A sent prompt as it was written (ConversationPromptBody.tsx on the desktop): its
/// words with their links, a slash command in blue, code in a code block, quoted
/// lines as a quote and the mentions the composer chipped as chips. Equatable, so the
/// bubble measuring it or the screen drawn again doesn't read it all again.
struct ConversationPromptBody: View, Equatable {
    let text: String
    var links = ConversationPromptLinks()

    static func == (a: Self, b: Self) -> Bool {
        a.text == b.text && a.links.files == b.links.files && a.links.quotes == b.links.quotes
            && (a.links.onOpenPath == nil) == (b.links.onOpenPath == nil)
            && (a.links.onShowItem == nil) == (b.links.onShowItem == nil)
    }

    private enum Part {
        case words([PromptPiece])
        case code(language: String, code: String)
        case quote(String)
        case block(PromptChip)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(Self.parts(PromptPieces.of(text)).enumerated()), id: \.offset) { _, part in
                switch part {
                case .words(let run):
                    words(run)
                        .font(.callout)
                        .fixedSize(horizontal: false, vertical: true)
                case .code(let language, let code):
                    MarkdownCodeBlock(code: code, language: language, wraps: language.isEmpty)
                case .quote(let quoted):
                    ConversationPromptQuote(text: quoted, source: links.quotes?.source(quoted), onShow: links.onShowItem)
                case .block(let chip):
                    ConversationPromptChip(chip: chip)
                }
            }
        }
        .environment(\.openURL, OpenURLAction { url in
            guard let path = links.files.path(of: url), let open = links.onOpenPath else { return .systemAction }
            open(path)
            return .handled
        })
    }

    private static func parts(_ pieces: [PromptPiece]) -> [Part] {
        var out: [Part] = []
        var run: [PromptPiece] = []
        func flush() {
            if !run.isEmpty { out.append(.words(run)) }
            run = []
        }
        for piece in pieces {
            switch piece {
            case .code(let language, let code): flush(); out.append(.code(language: language, code: code))
            case .quote(let quoted): flush(); out.append(.quote(quoted))
            case .block(let chip): flush(); out.append(.block(chip))
            default: run.append(piece)
            }
        }
        flush()
        return out
    }

    private func words(_ run: [PromptPiece]) -> Text {
        run.reduce(Text(verbatim: "")) { said, piece in
            switch piece {
            case .text(let text):
                return said + Text(linked(text))
            case .command(let name):
                var command = AttributedString(name)
                command.font = .callout.monospaced().weight(.medium)
                command.foregroundColor = .blue
                return said + Text(command)
            case .mention(let chip):
                let hue = chip.hue.color
                var name = AttributedString(" \(chip.label)")
                name.foregroundColor = hue
                if chip.kind == .file, let url = links.files.url(String(chip.sent.dropFirst())) { name.link = url }
                return said + Text(Image(systemName: chip.symbol)).foregroundColor(hue).font(.caption)
                    + Text(name).fontWeight(.medium)
            default:
                return said
            }
        }
    }

    private static let page = #/https?:\/\/[^\s<>"'`]+/#

    /// The words, with the pages they name opening in the browser and the files in
    /// the app, a long path shown as its file's name.
    private func linked(_ text: String) -> AttributedString {
        var out = AttributedString()
        var at = text.startIndex
        for m in text.matches(of: Self.page) {
            var address = String(m.output)
            while let last = address.last, ".,;:!?)]}'\"".contains(last) { address.removeLast() }
            let end = text.index(m.range.lowerBound, offsetBy: address.count)
            out += paths(text[at..<m.range.lowerBound])
            var shown = address.replacing(#/^https?:\/\//#, with: "")
            if shown.hasSuffix("/") { shown.removeLast() }
            var link = AttributedString(shown)
            link.link = URL(string: address)
            link.underlineStyle = .single
            out += link
            at = end
        }
        out += paths(text[at...])
        return out
    }

    private func paths(_ text: Substring) -> AttributedString {
        var out = AttributedString()
        var at = text.startIndex
        for range in ConversationFileLinks.written(in: text) {
            let written = String(text[range])
            guard let url = links.files.url(written) else { continue }
            out += AttributedString(text[at..<range.lowerBound])
            let shown = written.filter { $0 == "/" }.count >= 2 ? (written as NSString).lastPathComponent : written
            var link = AttributedString(shown)
            link.link = url
            link.font = .callout.monospaced()
            out += link
            at = range.upperBound
        }
        out += AttributedString(text[at...])
        return out
    }
}
