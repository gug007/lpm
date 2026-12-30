import SwiftUI

/// Who reads a reply aloud: its id, for its button to become Stop, and the title and
/// subtitle the lock screen shows.
struct ConversationReading: Equatable {
    let id: String
    let title: String
    let subtitle: String
}

/// What the agent said, its words selectable a range at a time and the files it
/// names opening. What lpm made for it shows large under the words, other
/// pictures it names small after that. A turn's reply keeps its actions under it, and marks the
/// sentence and word it's read aloud at, keeps that sentence in view, and reads on from a
/// sentence tapped. Equatable, so the Markdown isn't parsed
/// again each time another entry changes.
struct ConversationAnswer: View, Equatable {
    @Environment(AppModel.self) private var model
    @AppStorage(ReplyFooter.storageKey) private var footerRaw = ""
    let text: String
    /// Its entry; a reply in pieces goes by the last.
    let item: String
    let links: ConversationFileLinks
    var reply = false
    var project = ""
    /// Where the turn's edits are read, for the diffs its files list opens.
    var source: AnswerSource?
    var media: (made: [ConversationMedia], named: [ConversationMedia]) = ([], [])
    /// Nil where it isn't read aloud.
    var reading: ConversationReading?
    /// A turn's reply: what the turn ran on and took, beside its actions.
    var meta: ConversationReplyMeta?
    /// The tab's agent is at work, so the turn's undo waits.
    var undoHeld = false
    var provider = "claude"
    /// It's the session's last, whose line offers Mark as Read.
    var last = false
    /// The files the turn changed show under the reply.
    var filesOpen = false
    var onFiles: () -> Void = {}
    var onReview: (String?) -> Void = { _ in }
    let onOpenPath: (String) -> Void
    let onCompose: (String) -> Void
    var pin: PinnableMessage?
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    /// Asks about words of it in a fork; nil where the agent can't fork.
    var onAskAside: ((String) -> Void)?
    /// Keeps words of it as a to-do; nil on a Mac without them.
    var onTodo: ((String) -> Void)?
    var onRunCommand: ((String) -> Void)?

    static func == (a: Self, b: Self) -> Bool {
        a.text == b.text && a.item == b.item && a.links == b.links && a.reply == b.reply && a.reading == b.reading
            && a.meta == b.meta && a.undoHeld == b.undoHeld && a.provider == b.provider && a.filesOpen == b.filesOpen
            && a.last == b.last && a.pin == b.pin
            && a.project == b.project && a.source == b.source && a.media.made == b.media.made && a.media.named == b.media.named
            && (a.onFork == nil) == (b.onFork == nil) && (a.onForkCopy == nil) == (b.onForkCopy == nil)
            && (a.onAskAside == nil) == (b.onAskAside == nil) && (a.onTodo == nil) == (b.onTodo == nil)
            && (a.onRunCommand == nil) == (b.onRunCommand == nil)
    }

    var body: some View {
        let read = isRead
        let footer = ReplyFooter(raw: footerRaw)
        let parts = meta?.tagged(provider: provider, options: model.agentLaunch.options) ?? []
        // The work line over the reply says how long the turn took.
        let shown = parts.filter { footer.shows($0.item) && !($0.item == .worked && meta?.workLine == true) }
        let samples = Dictionary(parts.map { ($0.item, $0.text) }, uniquingKeysWith: { first, _ in first })
        VStack(alignment: .leading, spacing: 6) {
            SelectableMarkdownText(text, link: links.url, run: onRunCommand, mark: read ? model.speech.mark : nil,
                                   follow: read ? model.speech.follow.token : nil,
                                   onTapRead: read ? { model.speech.jump(block: $0, offset: $1) } : nil,
                                   labels: true, ask: reply ? onCompose : nil,
                                   offers: ConversationSelectionOffers(onQuote: { onCompose(quotedLines($0)) },
                                                                       onAskAside: onAskAside, onTodo: onTodo))
                .environment(\.openURL, OpenURLAction { url in
                    guard let path = links.path(of: url) else { return .systemAction }
                    onOpenPath(path)
                    return .handled
                })
            if !media.made.isEmpty {
                ConversationMediaMade(project: project, media: media.made, onOpen: onOpenPath)
                    .padding(.top, 8)
            }
            if !media.named.isEmpty {
                ConversationMediaShots(project: project, media: media.named, onOpen: onOpenPath)
                    .padding(.top, 8)
            }
            if reply {
                ConversationReplyLine(marks: last ? source : nil, hasMeta: meta != nil) {
                    actions(read, samples)
                } meta: {
                    metaLine(shown)
                }
                AnswerVideoFigure(project: project, item: item)
                if filesOpen, footer.shows(.files), let changes = meta?.changes, let source {
                    ConversationChangesCard(changes: changes, source: source, undo: meta?.undo, held: undoHeld,
                                            onOpenPath: onOpenPath, onReview: onReview)
                        .padding(.top, 2)
                }
            }
        }
        .background { ConversationPinMark(message: pin) }
    }

    private func metaLine(_ shown: [(item: ReplyFooterItem, text: String)]) -> some View {
        ConversationReplyMetaLine(parts: shown, changes: meta?.changes, filesOpen: filesOpen, onFiles: onFiles,
                                  undo: undo(shown)) {
            if let meta {
                ConversationReplyDetails(meta: meta, provider: provider, options: model.agentLaunch.options)
            }
        }
    }

    private func undo(_ shown: [(item: ReplyFooterItem, text: String)]) -> ConversationUndoTurnButton? {
        guard let undo = meta?.undo, let source else { return nil }
        return ConversationUndoTurnButton(undo: undo, source: source, held: undoHeld, inline: true,
                                          afterFiles: shown.contains { $0.item == .files })
    }

    private func actions(_ read: Bool, _ samples: [ReplyFooterItem: String]) -> some View {
        ConversationAnswerActions(text: text, item: item, reading: read, onRead: reading.map { reading in
            { model.speech.toggle(id: reading.id, title: reading.title, subtitle: reading.subtitle, markdown: text) }
        }, onCompose: onCompose, pin: pin, onFork: onFork, onForkCopy: onForkCopy, samples: samples)
    }

    private var isRead: Bool { reading.map { model.speech.isReading($0.id) } ?? false }
}
