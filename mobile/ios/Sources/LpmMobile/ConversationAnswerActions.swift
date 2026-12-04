import SwiftUI

/// What a turn's reply offers under it, as the desktop's row does: Copy, which
/// answers with a check, Read aloud, which while it reads says how the reading stands
/// and stops it, Quote in Reply, and More with the rest.
struct ConversationAnswerActions: View {
    let text: String
    /// This reply is being read aloud.
    var reading = false
    var onRead: (() -> Void)?
    let onCompose: (String) -> Void
    let onFork: (() -> Void)?
    let onForkCopy: (() -> Void)?
    @State private var copied = false

    var body: some View {
        HStack(spacing: 0) {
            Button {
                UIPasteboard.general.string = MarkdownText.plainText(text)
                Haptics.tap()
                copied = true
            } label: {
                icon(copied ? "checkmark" : "doc.on.doc", tint: copied ? .green : .secondary)
            }
            .accessibilityLabel(copied ? "Copied" : "Copy")
            if let onRead {
                if reading {
                    SpeechReadingPill(action: onRead)
                } else {
                    Button(action: onRead) { icon("speaker.wave.2") }
                        .accessibilityLabel("Read aloud")
                }
            }
            Button { onCompose(quoted) } label: { icon("arrowshape.turn.up.left") }
                .accessibilityLabel("Quote in Reply")
            Menu {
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
            } label: {
                icon("ellipsis")
            }
            .accessibilityLabel("More")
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

    private func icon(_ name: String, tint: Color = .secondary) -> some View {
        Image(systemName: name)
            .font(.system(size: 15))
            .foregroundStyle(tint)
            .frame(width: 34, height: 30)
            .contentShape(Rectangle())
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
