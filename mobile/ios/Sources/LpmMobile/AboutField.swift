import SwiftUI

/// The words the desktop uses for an About field.
enum AboutCopy {
    static let placeholder = "What it's for, with links to the ticket or thread"

    static func linkCount(_ n: Int) -> String { n == 1 ? "1 link:" : "\(n) links:" }
}

/// A link's site icon from the Mac, or its letter on the site's color.
struct LinkIconView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let link: AboutLink
    var size: CGFloat = 14
    /// How long to hold the ask, for a link that may still be being typed: its
    /// site changes with each key.
    var wait: Duration = .zero

    var body: some View {
        Group {
            if let icon = model.linkIcons.icon(for: link) {
                switch icon.tone?.look(dark: scheme == .dark) ?? .plain {
                case .tint:
                    Image(uiImage: icon.image)
                        .renderingMode(.template)
                        .resizable()
                        .interpolation(.high)
                        .scaledToFit()
                        .foregroundStyle(.primary)
                case .plate:
                    Image(uiImage: icon.image)
                        .resizable()
                        .interpolation(.high)
                        .scaledToFit()
                        .padding(1)
                        .background(Color.primary)
                case .plain:
                    Image(uiImage: icon.image)
                        .resizable()
                        .interpolation(.high)
                        .scaledToFit()
                }
            } else {
                Text(link.glyph)
                    .font(.system(size: size * 0.66, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: size, height: size)
                    .background(link.tileColor, in: RoundedRectangle(cornerRadius: size * 0.22))
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: size * 0.22))
        .accessibilityHidden(true)
        .task(id: link.site) {
            if wait > .zero { try? await Task.sleep(for: wait) }
            guard !Task.isCancelled else { return }
            model.linkIcons.request(link)
        }
    }
}

/// The links an About holds, as chips that open them.
struct AboutLinkChips: View {
    @Environment(\.openURL) private var openURL
    let links: [AboutLink]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                Text(AboutCopy.linkCount(links.count))
                    .foregroundStyle(.secondary)
                ForEach(links) { link in
                    Button {
                        if let url = URL(string: link.url) { openURL(url) }
                    } label: {
                        HStack(spacing: 4) {
                            LinkIconView(link: link, size: 12, wait: .milliseconds(600))
                            Text(link.name).lineLimit(1)
                        }
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .overlay(
                            RoundedRectangle(cornerRadius: 6)
                                .strokeBorder(Color.secondary.opacity(0.5), style: StrokeStyle(lineWidth: 1, dash: [3, 2]))
                        )
                    }
                    .buttonStyle(.borderless)
                    .accessibilityLabel("Open \(link.what)")
                }
            }
            .font(.caption)
        }
    }
}

/// A project's About as it's typed: one line while empty, growing with its text,
/// with the links it holds listed under it.
struct AboutField: View {
    @Binding var text: String
    var maxLines = 8
    var autoFocus = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            TextField(AboutCopy.placeholder, text: $text, axis: .vertical)
                .lineLimit(1...maxLines)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.sentences)
                .focused($focused)
                .onAppear { if autoFocus { focused = true } }
                .accessibilityLabel("About")
            let links = AboutLinks.links(in: text)
            if !links.isEmpty {
                AboutLinkChips(links: links)
            }
        }
    }
}
