import SwiftUI

/// A card's top line: what it holds, after `icon`. With `open` it's the button that
/// shuts the card down to this line and opens it again.
struct ConversationCardHeading<Header: View>: View {
    @Environment(\.readerToggles) private var readerToggles
    let icon: String
    var open: Binding<Bool>? = nil
    @ViewBuilder let header: () -> Header

    var body: some View {
        if let open {
            Button {
                readerToggles.flip(open)
            } label: {
                line(expanded: open.wrappedValue).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(open.wrappedValue ? "Expanded" : "Collapsed")
        } else {
            line(expanded: nil).accessibilityElement(children: .combine)
        }
    }

    private func line(expanded: Bool?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: icon)
                .foregroundStyle(.secondary)
                .accessibilityHidden(true)
            header()
            if let expanded {
                Spacer(minLength: 4)
                ConversationChevron(expanded: expanded)
            }
        }
        .font(.subheadline)
        .lineLimit(1)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, minHeight: 36, alignment: .leading)
    }
}
