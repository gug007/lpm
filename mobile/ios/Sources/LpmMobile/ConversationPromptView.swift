import SwiftUI

/// What the person asked and what they attached, with when they asked it beside it and
/// where from under it. A long one fades out past a screenful and says how much more
/// there is.
struct ConversationPrompt: View {
    @Environment(ConversationPinning.self) private var pinning: ConversationPinning?
    @Environment(\.dynamicTypeSize) private var typeSize
    let text: String
    var images = 0
    var at: Date?
    var origin: PromptOrigin?
    /// Where its images are, to show them: the tab and the entry.
    var image: (source: AnswerSource, item: String)?
    var links = ConversationPromptLinks()
    /// `text` is only its start.
    var cut: CutPrompt?
    /// It never reached the agent.
    var failed = false
    var pin: PinnableMessage?
    var onCompose: ((String) -> Void)?
    /// Asks to go back to before this prompt; nil where the agent can't.
    var onRewind: (() -> Void)?
    var onFork: (() -> Void)?
    /// Shuts every fold opened in the conversation: the desktop's Collapse all.
    var onCollapse: (() -> Void)?

    /// At the largest text sizes it would leave the bubble no room, and goes under it.
    private var timeBeside: Bool { at != nil && !typeSize.isAccessibilitySize }
    private var isPinned: Bool { pin.map { pinning?.held($0.ids) != nil } ?? false }

    var body: some View {
        VStack(alignment: .trailing, spacing: 4) {
            HStack(alignment: .bottom, spacing: 8) {
                Spacer(minLength: timeBeside ? 0 : 32)
                if timeBeside, let at {
                    Text(at, format: .dateTime.hour().minute())
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                        .fixedSize()
                        .padding(.bottom, 13)
                        // Clear of the pin in the margin.
                        .padding(.trailing, isPinned ? 16 : 0)
                }
                ConversationPromptBubble(text: text, images: images, image: image, links: links, cut: cut,
                                         failed: failed)
                    .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .contextMenu {
                        ConversationPinMenuButton(message: pin)
                        Button { whole { UIPasteboard.general.string = $0 } } label: { Label("Copy", systemImage: "doc.on.doc") }
                        if let onCompose, !text.isEmpty {
                            Button { whole(onCompose) } label: { Label("Edit and Resend", systemImage: "pencil") }
                        }
                        if let onRewind, ConversationRewind.rewindsTo(text) {
                            Button(action: onRewind) {
                                Label("Rewind to Here", systemImage: "clock.arrow.circlepath")
                            }
                        }
                        if let onFork {
                            Button(action: onFork) { Label("Fork Session", systemImage: "arrow.triangle.branch") }
                        }
                        if let onCollapse {
                            Divider()
                            Button(action: onCollapse) {
                                Label("Collapse All", systemImage: "rectangle.compress.vertical")
                            }
                        }
                    }
                    .background { ConversationPinMark(message: pin, top: 12, aside: 20) }
                    .accessibilitySortPriority(1)
            }
            if origin != nil || (at != nil && !timeBeside) {
                HStack(spacing: 4) {
                    if let origin {
                        Image(systemName: origin.symbol)
                        Text(origin.label).lineLimit(1)
                    }
                    if origin != nil, at != nil, !timeBeside { Text("·") }
                    if let at, !timeBeside { Text(at, format: .dateTime.hour().minute()) }
                }
                .font(.caption2)
                .foregroundStyle(.secondary)
                .padding(.trailing, 6)
            }
        }
        // Its pictures are buttons of their own.
        .accessibilityElement(children: image != nil && images > 0 ? .contain : .combine)
    }

    private func whole(_ go: @escaping (String) -> Void) {
        guard let cut else { return go(text) }
        Task { if let text = await cut.read(false) { go(text) } }
    }
}

/// A prompt too long for the list, which has only its start: all it says once read, what
/// to draw until then when it was cut inside a block, and what reads it, nil when it
/// couldn't. `quiet`: nobody asked, so a failure isn't said.
struct CutPrompt {
    let whole: String?
    let closed: String?
    let read: (_ quiet: Bool) async -> String?
}

/// A prompt's bubble: its pictures whole, then its words, which fade out past
/// twelve lines with how many more there are.
struct ConversationPromptBubble: View {
    @Environment(AppModel.self) private var model
    @Environment(\.readerToggles) private var readerToggles
    let text: String
    var images = 0
    var image: (source: AnswerSource, item: String)?
    var links = ConversationPromptLinks()
    var cut: CutPrompt?
    var failed = false
    @State private var expanded = false
    @State private var height: CGFloat = 0

    private static let foldedLines = 12
    private var line: CGFloat { UIFont.preferredFont(forTextStyle: .callout).lineHeight }
    /// Lines past the fold; none when it fits, or when folding would hide one line.
    private var hidden: Int {
        let over = Int((height / line).rounded()) - Self.foldedLines
        return over >= 2 ? over : 0
    }
    private var unread: Bool { cut != nil && cut?.whole == nil }
    private var written: String { cut?.whole ?? cut?.closed ?? text }

    var body: some View {
        let folded = hidden > 0 && !expanded
        // One that asks for a video says so in a line of its own, not by the command that does.
        let video = VideoRequest.read(written)
        let words = video?.about ?? written
        VStack(alignment: .leading, spacing: 6) {
            if images > 0 { attached }
            if let video { VideoRequestLabel(quality: video.quality) }
            if !words.isEmpty {
                ConversationPromptBody(text: words, links: links)
                    .equatable()
                    .fixedSize(horizontal: false, vertical: true)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
                    .frame(maxHeight: folded ? line * CGFloat(Self.foldedLines) : nil, alignment: .top)
                    .clipped()
                    .mask {
                        LinearGradient(stops: [.init(color: .black, location: 0),
                                               .init(color: .black, location: folded ? 0.82 : 1),
                                               .init(color: folded ? .clear : .black, location: 1)],
                                       startPoint: .top, endPoint: .bottom)
                    }
            }
            if hidden > 0 {
                Button {
                    readerToggles.flip($expanded)
                } label: {
                    Label(expanded ? "Show Less" : unread ? "Show More" : "Show \(hidden) More Lines",
                          systemImage: expanded ? "chevron.up" : "chevron.down")
                        .labelStyle(TrailingIconLabelStyle())
                }
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
                .buttonStyle(.plain)
            }
        }
        .fills(expanded && !unread)
        .task(id: unread && (expanded || cut?.closed != nil)) {
            guard unread, expanded || cut?.closed != nil else { return }
            _ = await cut?.read(!expanded)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(failed ? Color.red.opacity(0.1) : Color.primary.opacity(0.1),
                    in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay {
            if failed {
                RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color.red.opacity(0.35), lineWidth: 1)
            }
        }
    }

    @ViewBuilder
    private var attached: some View {
        if let image, model.conversations.showsImages {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .bottom, spacing: 6) {
                    ForEach(0..<images, id: \.self) { index in
                        ConversationImageThumb(source: image.source, item: image.item, index: index, count: images)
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

private struct TrailingIconLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 2) {
            configuration.title
            configuration.icon.imageScale(.small)
        }
    }
}
