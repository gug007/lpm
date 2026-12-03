import SwiftUI
import UIKit

/// Markdown whose words select a range at a time, with handles, as a chat app's
/// answers do: each run of prose is one text view, so a selection runs across its
/// paragraphs, headings and lists, and code blocks and rules sit between runs. Links
/// go to the environment's `openURL`. `mark` is what's being read aloud.
struct SelectableMarkdownText: View {
    private let pieces: [Piece]
    private let link: ((String) -> URL?)?
    private let run: ((String) -> Void)?
    private let mark: SpokenMark?

    init(_ text: String, link: ((String) -> URL?)? = nil, run: ((String) -> Void)? = nil, mark: SpokenMark? = nil) {
        pieces = Piece.split(MarkdownBlock.parse(text))
        self.link = link
        self.run = run
        self.mark = mark
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(pieces) { piece in
                switch piece.kind {
                case .prose(let blocks):
                    MarkdownProseView(blocks: blocks, link: link,
                                      mark: blocks.contains { $0.id == mark?.block } ? mark : nil)
                case .code(let code, let language, let wraps):
                    MarkdownCodeBlock(code: code, language: language, wraps: wraps, run: run)
                case .rule:
                    Divider().padding(.vertical, 2)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private struct Piece: Identifiable {
        enum Kind {
            case prose([MarkdownBlock])
            case code(String, language: String, wraps: Bool)
            case rule
        }

        let id: Int
        let kind: Kind

        static func split(_ blocks: [MarkdownBlock]) -> [Piece] {
            var pieces: [Piece] = []
            var prose: [MarkdownBlock] = []
            func settle() {
                guard let first = prose.first else { return }
                pieces.append(Piece(id: first.id, kind: .prose(prose)))
                prose = []
            }
            for block in blocks {
                switch block.kind {
                case .code(let wraps, let language):
                    settle()
                    pieces.append(Piece(id: block.id, kind: .code(block.text, language: language, wraps: wraps)))
                case .rule:
                    settle()
                    pieces.append(Piece(id: block.id, kind: .rule))
                case .heading, .paragraph, .listItem:
                    prose.append(block)
                }
            }
            settle()
            return pieces
        }
    }
}

/// A run of prose in a text view that selects and doesn't scroll, as tall as its
/// words at the width it's given.
private struct MarkdownProseView: UIViewRepresentable {
    let blocks: [MarkdownBlock]
    let link: ((String) -> URL?)?
    let mark: SpokenMark?
    @Environment(\.openURL) private var openURL
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> UITextView {
        let view = UITextView(usingTextLayoutManager: true)
        view.isEditable = false
        view.isSelectable = true
        view.isScrollEnabled = false
        view.backgroundColor = .clear
        view.textContainerInset = .zero
        view.textContainer.lineFragmentPadding = 0
        view.linkTextAttributes = [.foregroundColor: MarkdownProse.accent]
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        view.delegate = context.coordinator
        return view
    }

    func updateUIView(_ view: UITextView, context: Context) {
        context.coordinator.openURL = openURL
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(dynamicTypeSize))
        let text = MarkdownProse.attributed(blocks, link: link, traits: traits, mark: mark)
        // Set again only when it changed: setting it drops the reader's selection.
        if view.attributedText != text { view.attributedText = text }
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UITextView, context: Context) -> CGSize? {
        guard let width = proposal.width, width.isFinite else { return nil }
        let fit = uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
        return CGSize(width: width, height: ceil(fit.height))
    }

    final class Coordinator: NSObject, UITextViewDelegate {
        var openURL: OpenURLAction?

        func textView(_ textView: UITextView, primaryActionFor textItem: UITextItem,
                      defaultAction: UIAction) -> UIAction? {
            guard case .link(let url) = textItem.content, let openURL else { return defaultAction }
            return UIAction { _ in openURL(url) }
        }

        /// A web link's held press previews it; a file's has nothing to preview.
        func textView(_ textView: UITextView, menuConfigurationFor textItem: UITextItem,
                      defaultMenu: UIMenu) -> UITextItem.MenuConfiguration? {
            guard case .link(let url) = textItem.content, url.scheme != "http", url.scheme != "https" else {
                return UITextItem.MenuConfiguration(menu: defaultMenu)
            }
            return nil
        }
    }
}
