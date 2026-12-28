import SwiftUI

/// One message among those delivered together: its sender, how its turn went and
/// its first words. It opens to the whole of it.
struct ConversationTeammateRow: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let message: ConversationTeammateMessage
    @Environment(\.readerToggles) private var readerToggles
    @State private var expanded = false

    private var failed: Bool { message.state == .failed }
    private var gist: String {
        message.gist.isEmpty && message.state == .idle ? "went idle" : message.gist
    }

    var body: some View {
        ConversationStepBox(failed: failed) {
            Button {
                readerToggles.flip($expanded)
            } label: {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    Circle()
                        .fill(message.tint.accent)
                        .frame(width: 7, height: 7)
                        .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                    Text(message.name)
                        .fontWeight(.semibold)
                        .foregroundStyle(message.tint.text)
                        .fixedSize()
                    if message.state == .finished { ConversationMark(state: .done, running: false) }
                    if failed { ConversationMark(state: .failed, running: false) }
                    Text(gist)
                        .foregroundStyle(failed ? Color.red : Color.secondary)
                        .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
                    Spacer(minLength: 4)
                    ConversationChevron(expanded: expanded)
                }
                .font(.subheadline)
                .frame(minHeight: 24)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(message.text.isEmpty)
            .accessibilityLabel([message.name, stateWord, gist].compactMap { $0 }.joined(separator: ", "))
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded {
                if failed {
                    Text(message.text).font(.subheadline).foregroundStyle(.red).textSelection(.enabled)
                } else {
                    MarkdownText(message.text)
                }
                Button { UIPasteboard.general.string = message.text } label: {
                    Label("Copy", systemImage: "doc.on.doc").font(.caption).frame(minHeight: 44)
                }
                .buttonStyle(.plain)
                .foregroundStyle(.secondary)
                .padding(.vertical, -10)
            }
        }
    }

    private var stateWord: String? {
        switch message.state {
        case .finished: "Finished"
        case .failed: "Stopped"
        case .idle, .message: nil
        }
    }
}
