import SwiftUI
import UIKit

/// Markdown whose words select a range at a time, with handles, as a chat app's
/// answers do: each run of prose is one text view, so a selection runs across its
/// paragraphs, headings and lists, and code blocks, quotes, tables and rules sit
/// between runs. Links
/// go to the environment's `openURL`. `mark` is what's being read aloud; given `follow`,
/// its sentence is kept in view, and a new value brings it back. `onTapRead` takes a tap
/// in the words read, by block and how far into its words. `labels`: the words are an
/// agent's, whose paragraphs opening "Warning:" are callouts. Given `ask`, each next
/// step the words end on has a button that puts it in the composer. `offers`: what the
/// menu over selected words has besides the system's.
struct SelectableMarkdownText: View {
    private let pieces: [Piece]
    private let link: ((String) -> URL?)?
    private let run: ((String) -> Void)?
    private let mark: SpokenMark?
    private let follow: Int?
    private let onTapRead: ((Int, Int) -> Void)?
    private let ask: ((String) -> Void)?
    private let offers: ConversationSelectionOffers?

    init(_ text: String, link: ((String) -> URL?)? = nil, run: ((String) -> Void)? = nil, mark: SpokenMark? = nil,
         follow: Int? = nil, onTapRead: ((Int, Int) -> Void)? = nil, labels: Bool = false,
         ask: ((String) -> Void)? = nil, offers: ConversationSelectionOffers? = nil) {
        let blocks = MarkdownBlock.parse(text, labels: labels)
        pieces = Piece.split(blocks, followUps: ask == nil ? [:] : MarkdownFollowUps.items(blocks))
        self.link = link
        self.run = run
        self.mark = mark
        self.follow = follow
        self.onTapRead = onTapRead
        self.ask = ask
        self.offers = offers
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(pieces) { piece in
                switch piece.kind {
                case .prose(let blocks):
                    MarkdownProseView(blocks: blocks, link: link,
                                      mark: blocks.contains { $0.id == mark?.block } ? mark : nil,
                                      follow: follow, onTapRead: onTapRead, offers: offers)
                case .followUp(let block, let text):
                    HStack(alignment: .top, spacing: 8) {
                        MarkdownProseView(blocks: [block], link: link, mark: mark?.block == block.id ? mark : nil,
                                          follow: follow, onTapRead: onTapRead, offers: offers)
                        Button {
                            Haptics.tap()
                            ask?(text)
                        } label: {
                            Image(systemName: "arrow.up.circle.fill")
                                .font(.title3)
                                .foregroundStyle(.secondary)
                                .frame(width: 32, height: 24)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Ask: \(text)")
                    }
                case .code(let code, let language, let wraps, let file):
                    MarkdownCodeBlock(code: code, language: language, file: file, wraps: wraps, run: run, link: link,
                                      reading: mark?.block == piece.id)
                case .quote(let block):
                    MarkdownProseView(blocks: [block], link: link, mark: mark?.block == block.id ? mark : nil,
                                      follow: follow, onTapRead: onTapRead, offers: offers)
                        .modifier(MarkdownQuoteBar())
                case .table(let table):
                    MarkdownTableView(table: table, link: link)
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
            /// A next step the words end on, with the words it's asked with.
            case followUp(MarkdownBlock, String)
            case code(String, language: String, wraps: Bool, file: CodeFile?)
            case quote(MarkdownBlock)
            case table(MarkdownTable)
            case rule
        }

        let id: Int
        let kind: Kind

        static func split(_ blocks: [MarkdownBlock], followUps: [Int: String] = [:]) -> [Piece] {
            var pieces: [Piece] = []
            var prose: [MarkdownBlock] = []
            func settle() {
                guard let first = prose.first else { return }
                pieces.append(Piece(id: first.id, kind: .prose(prose)))
                prose = []
            }
            for block in blocks {
                if let text = followUps[block.id] {
                    settle()
                    pieces.append(Piece(id: block.id, kind: .followUp(block, text)))
                    continue
                }
                switch block.kind {
                case .code(let wraps, let language, let file):
                    settle()
                    pieces.append(Piece(id: block.id,
                                        kind: .code(block.text, language: language, wraps: wraps, file: file)))
                case .quote:
                    settle()
                    pieces.append(Piece(id: block.id, kind: .quote(block)))
                case .table(let table):
                    settle()
                    pieces.append(Piece(id: block.id, kind: .table(table)))
                case .rule:
                    settle()
                    pieces.append(Piece(id: block.id, kind: .rule))
                case .heading, .paragraph, .listItem, .callout:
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
    let follow: Int?
    let onTapRead: ((Int, Int) -> Void)?
    let offers: ConversationSelectionOffers?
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
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped(_:)))
        tap.cancelsTouchesInView = false
        tap.delegate = context.coordinator
        view.addGestureRecognizer(tap)
        return view
    }

    func updateUIView(_ view: UITextView, context: Context) {
        context.coordinator.openURL = openURL
        context.coordinator.onTapRead = onTapRead
        context.coordinator.offers = offers
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(dynamicTypeSize))
        let text = MarkdownProse.attributed(blocks, link: link, traits: traits, mark: mark)
        // Set again only when it changed: setting it drops the reader's selection.
        if view.attributedText != text { view.attributedText = text }
        context.coordinator.follow(mark, token: follow, in: view)
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UITextView, context: Context) -> CGSize? {
        guard let width = proposal.width, width.isFinite else { return nil }
        let fit = uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
        return CGSize(width: width, height: ceil(fit.height))
    }

    final class Coordinator: NSObject, UITextViewDelegate, UIGestureRecognizerDelegate {
        var openURL: OpenURLAction?
        var onTapRead: ((Int, Int) -> Void)?
        var offers: ConversationSelectionOffers?
        private var followed: Followed?

        private struct Followed: Equatable {
            let block: Int
            let sentence: NSRange
            let token: Int
        }

        /// Brings the sentence being read into view each time it moves on, or `token` changes.
        func follow(_ mark: SpokenMark?, token: Int?, in view: UITextView) {
            guard let mark, let token else {
                followed = nil
                return
            }
            let now = Followed(block: mark.block, sentence: mark.sentence, token: token)
            guard now != followed else { return }
            followed = now
            DispatchQueue.main.async { [weak view] in
                guard let view, let rect = Self.rect(of: mark, in: view) else { return }
                ScrollReveal.reveal(rect, in: view)
            }
        }

        private static func rect(of mark: SpokenMark, in view: UITextView) -> CGRect? {
            guard let text = view.attributedText,
                  let words = MarkdownProse.wordsRange(of: mark.block, in: text),
                  NSMaxRange(mark.sentence) <= words.length,
                  let start = view.position(from: view.beginningOfDocument,
                                            offset: words.location + mark.sentence.location),
                  let end = view.position(from: start, offset: mark.sentence.length),
                  let range = view.textRange(from: start, to: end) else { return nil }
            let rects = view.selectionRects(for: range).map(\.rect).filter { !$0.isEmpty && !$0.isInfinite }
            guard let first = rects.first else { return nil }
            return rects.dropFirst().reduce(first) { $0.union($1) }
        }

        /// A tap in the words being read reads on from there; a link keeps its own tap.
        @objc func tapped(_ tap: UITapGestureRecognizer) {
            guard let onTapRead, let view = tap.view as? UITextView, let text = view.attributedText else { return }
            let point = tap.location(in: view)
            guard let position = view.characterRange(at: point)?.start ?? view.closestPosition(to: point) else { return }
            let index = view.offset(from: view.beginningOfDocument, to: position)
            guard index < text.length, text.attribute(.link, at: index, effectiveRange: nil) == nil,
                  let spot = MarkdownProse.spot(at: index, in: text) else { return }
            onTapRead(spot.block, spot.offset)
        }

        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer,
                               shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
            true
        }

        func textView(_ textView: UITextView, editMenuForTextIn range: NSRange,
                      suggestedActions: [UIMenuElement]) -> UIMenu? {
            offers?.menu(for: range, in: textView, before: suggestedActions)
        }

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
