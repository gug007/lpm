import SwiftUI

/// What a turn's reply offers under it, as the desktop's row does: Copy, which
/// answers with a check, Read aloud, which while it reads says how the reading stands
/// and stops it, and held offers the engine and speed, Quote in Reply, and More with
/// the rest. A button left out of the row
/// in Customize Footer moves into More, where Pin is until it's switched on.
struct ConversationAnswerActions: View {
    let text: String
    /// This reply is being read aloud.
    var reading = false
    var onRead: (() -> Void)?
    let onCompose: (String) -> Void
    /// Nil where it can't be pinned.
    var pin: PinnableMessage?
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    /// This reply's own details, said beside their switches in Customize Footer.
    var samples: [ReplyFooterItem: String] = [:]
    @Environment(ConversationPinning.self) private var pinning: ConversationPinning?
    @AppStorage(ReplyFooter.storageKey) private var footerRaw = ""
    @State private var copied = false
    @State private var customizing = false

    var body: some View {
        let footer = ReplyFooter(raw: footerRaw)
        HStack(spacing: 0) {
            if footer.shows(.copy) {
                Button(action: copy) {
                    icon(copied ? "checkmark" : "doc.on.doc", tint: copied ? .green : .secondary)
                }
                .accessibilityLabel(copied ? "Copied" : "Copy")
            }
            if let onRead {
                if reading {
                    SpeechReadingPill(action: onRead)
                } else if footer.shows(.read) {
                    Menu {
                        SpeechQuickMenu(onRead: onRead)
                    } label: {
                        icon("speaker.wave.2")
                    } primaryAction: { onRead() }
                    .accessibilityLabel("Read aloud")
                }
            }
            if footer.shows(.quote) {
                Button { onCompose(quoted) } label: { icon("quote.closing") }
                    .accessibilityLabel("Quote in Reply")
            }
            if footer.shows(.pin), let pinning, pinning.pinned != nil, let pin {
                let pinned = pinning.held(pin.ids) != nil
                Button {
                    Haptics.tap()
                    pin.toggle(pinning)
                } label: {
                    icon(pinned ? "pin.fill" : "pin", tint: pinned ? .accentColor : .secondary)
                }
                .accessibilityLabel(pinned ? "Unpin" : "Pin")
            }
            Menu {
                if !footer.shows(.copy) {
                    Button(action: copy) { Label("Copy", systemImage: "doc.on.doc") }
                }
                if let onRead, !reading, !footer.shows(.read) {
                    Button(action: onRead) { Label("Read Aloud", systemImage: "speaker.wave.2") }
                }
                if !footer.shows(.quote) {
                    Button { onCompose(quoted) } label: { Label("Quote in Reply", systemImage: "quote.closing") }
                }
                if !footer.shows(.pin) { ConversationPinMenuButton(message: pin) }
                Button { UIPasteboard.general.string = text } label: {
                    Label("Copy as Markdown", systemImage: "doc.plaintext")
                }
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
                Divider()
                Button { customizing = true } label: {
                    Label("Customize Footer…", systemImage: "slider.horizontal.3")
                }
            } label: {
                icon("ellipsis")
            }
            .accessibilityLabel("More")
        }
        .sheet(isPresented: $customizing) {
            ReplyFooterSheet(footer: Binding(get: { ReplyFooter(raw: footerRaw) }, set: { footerRaw = $0.raw }),
                             canRead: onRead != nil, canPin: pinning?.pinned != nil && pin != nil, samples: samples)
        }
        .buttonStyle(.plain)
        // The first icon lines up with the words above it.
        .padding(.leading, -9)
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }

    private func copy() {
        UIPasteboard.general.string = MarkdownText.plainText(text)
        Haptics.tap()
        copied = true
    }

    private func icon(_ name: String, tint: Color = .secondary) -> some View {
        Image(systemName: name)
            .font(.system(size: 15))
            .foregroundStyle(tint)
            .frame(width: 34, height: 30)
            .contentShape(Rectangle())
    }

    private var quoted: String {
        quotedLines(MarkdownText.plainText(text))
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
