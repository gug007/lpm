import SwiftUI

/// What the person asked, with when and what they attached. A long one stops at a
/// screenful until it's opened.
struct ConversationPrompt: View {
    @Environment(AppModel.self) private var model
    let text: String
    var images = 0
    var at: Date?
    /// Where its images are, to show them: the tab and the entry.
    var image: (source: AnswerSource, item: String)?
    var onCompose: ((String) -> Void)?
    /// Asks to go back to before this prompt; nil where the agent can't.
    var onRewind: (() -> Void)?
    @State private var expanded = false
    /// The text's height whole, and as folded.
    @State private var fullHeight: CGFloat = 0
    @State private var foldedHeight: CGFloat = 0

    private static let foldedLines = 12
    /// The fold cuts something off at the bubble's width.
    private var isLong: Bool { expanded || fullHeight > foldedHeight + 1 }

    var body: some View {
        VStack(alignment: .trailing, spacing: 4) {
            HStack {
                Spacer(minLength: 40)
                bubble
                    .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .contextMenu {
                        Button { UIPasteboard.general.string = text } label: { Label("Copy", systemImage: "doc.on.doc") }
                        if let onCompose, !text.isEmpty {
                            Button { onCompose(text) } label: { Label("Edit and Resend", systemImage: "pencil") }
                        }
                        if let onRewind, !text.isEmpty {
                            Button(action: onRewind) {
                                Label("Rewind to Here", systemImage: "clock.arrow.circlepath")
                            }
                        }
                    }
            }
            if let at {
                Text(at, format: .dateTime.hour().minute())
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .padding(.trailing, 6)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var bubble: some View {
        VStack(alignment: .leading, spacing: 6) {
            if images > 0 { attached }
            if !text.isEmpty {
                Text(text)
                    .font(.callout)
                    .lineLimit(expanded ? nil : Self.foldedLines)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foldedHeight = $0 }
                    .background(alignment: .top) {
                        Text(text)
                            .font(.callout)
                            .fixedSize(horizontal: false, vertical: true)
                            .hidden()
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fullHeight = $0 }
                    }
            }
            if isLong {
                Button(expanded ? "Show Less" : "Show More") { expanded.toggle() }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color.primary.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    @ViewBuilder
    private var attached: some View {
        if let image, model.conversations.showsImages {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .bottom, spacing: 6) {
                    ForEach(0..<images, id: \.self) { index in
                        ConversationImageThumb(source: image.source, item: image.item, index: index)
                    }
                }
            }
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        } else {
            Label(images == 1 ? "1 image" : "\(images) images", systemImage: "photo")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
    }
}
