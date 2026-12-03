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
/// sentence and word it's read aloud at. Equatable, so the Markdown isn't parsed
/// again each time another entry changes.
struct ConversationAnswer: View, Equatable {
    @Environment(AppModel.self) private var model
    let text: String
    let links: ConversationFileLinks
    var reply = false
    var project = ""
    var media: (made: [ConversationMedia], named: [ConversationMedia]) = ([], [])
    /// Nil where it isn't read aloud.
    var reading: ConversationReading?
    let onOpenPath: (String) -> Void
    let onCompose: (String) -> Void
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    var onRunCommand: ((String) -> Void)?

    static func == (a: Self, b: Self) -> Bool {
        a.text == b.text && a.links == b.links && a.reply == b.reply && a.reading == b.reading
            && a.project == b.project && a.media.made == b.media.made && a.media.named == b.media.named
            && (a.onFork == nil) == (b.onFork == nil) && (a.onForkCopy == nil) == (b.onForkCopy == nil)
            && (a.onRunCommand == nil) == (b.onRunCommand == nil)
    }

    var body: some View {
        let read = isRead
        VStack(alignment: .leading, spacing: 6) {
            SelectableMarkdownText(text, link: links.url, run: onRunCommand, mark: read ? model.speech.mark : nil)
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
                ConversationAnswerActions(text: text, reading: read, onRead: reading.map { reading in
                    { model.speech.toggle(id: reading.id, title: reading.title, subtitle: reading.subtitle, markdown: text) }
                }, onCompose: onCompose, onFork: onFork, onForkCopy: onForkCopy)
            }
        }
    }

    private var isRead: Bool { reading.map { model.speech.isReading($0.id) } ?? false }
}
