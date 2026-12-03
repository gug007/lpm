import SwiftUI

/// What the agent said, with the files it names opening and a long-press menu to
/// copy, quote or share it, or fork the session. Equatable, so the Markdown isn't
/// parsed again each time another entry changes.
struct ConversationAnswer: View, Equatable {
    let text: String
    let links: ConversationFileLinks
    let onOpenPath: (String) -> Void
    let onCompose: (String) -> Void
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    var onRunCommand: ((String) -> Void)?

    static func == (a: Self, b: Self) -> Bool {
        a.text == b.text && a.links == b.links
            && (a.onFork == nil) == (b.onFork == nil) && (a.onForkCopy == nil) == (b.onForkCopy == nil)
            && (a.onRunCommand == nil) == (b.onRunCommand == nil)
    }

    var body: some View {
        MarkdownText(text, selectable: false, link: links.url, run: onRunCommand)
            .environment(\.openURL, OpenURLAction { url in
                guard let path = links.path(of: url) else { return .systemAction }
                onOpenPath(path)
                return .handled
            })
            .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 8, style: .continuous))
            .contextMenu {
                Button { UIPasteboard.general.string = MarkdownText.plainText(text) } label: {
                    Label("Copy", systemImage: "doc.on.doc")
                }
                Button { UIPasteboard.general.string = text } label: {
                    Label("Copy as Markdown", systemImage: "doc.plaintext")
                }
                Button { onCompose(quoted) } label: { Label("Quote in Reply", systemImage: "text.quote") }
                ShareLink(item: SharedAnswer(markdown: text), preview: SharePreview("Answer")) {
                    Label("Share", systemImage: "square.and.arrow.up")
                }
                if onFork != nil || onForkCopy != nil {
                    Divider()
                }
                if let onFork {
                    Button(action: onFork) { Label("Fork Session", systemImage: "arrow.triangle.branch") }
                }
                if let onForkCopy {
                    Button(action: onForkCopy) { Label("Fork into Copy", systemImage: "plus.square.on.square") }
                }
            }
    }

    private var quoted: String {
        MarkdownText.plainText(text)
            .split(separator: "\n", omittingEmptySubsequences: false)
            .map { $0.isEmpty ? ">" : "> " + $0 }
            .joined(separator: "\n") + "\n\n"
    }
}

/// An answer shared as plain text: its Markdown comes out only once it's shared,
/// not each time the answer is drawn.
private struct SharedAnswer: Transferable {
    let markdown: String

    static var transferRepresentation: some TransferRepresentation {
        ProxyRepresentation { MarkdownText.plainText($0.markdown) }
    }
}
