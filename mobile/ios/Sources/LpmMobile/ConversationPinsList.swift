import SwiftUI

/// Every pin in the chat, in its order, under the bar's list button: one to go to, or to
/// unpin.
struct ConversationPinsList: View {
    let placed: [PlacedPin]
    /// The one the bar shows.
    let shown: String
    let onGo: (PlacedPin) -> Void
    let onUnpin: (String) -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(placed) { entry in
                    HStack(spacing: 4) {
                        Button { onGo(entry) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(entry.pin.label)
                                    .font(.subheadline)
                                    .foregroundStyle(entry.id == shown ? Color.accentColor : .primary)
                                    .lineLimit(2)
                                    .multilineTextAlignment(.leading)
                                if let when = entry.pin.when {
                                    Text(when).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        Button { onUnpin(entry.id) } label: {
                            Image(systemName: "xmark")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                                .frame(width: 40, height: 40)
                                .contentShape(Rectangle())
                        }
                        .accessibilityLabel("Unpin")
                    }
                    .padding(.leading, 16)
                    .padding(.trailing, 4)
                    .padding(.vertical, 6)
                    if entry.id != placed.last?.id { Divider().padding(.leading, 16) }
                }
            }
            .padding(.vertical, 6)
        }
        .scrollBounceBehavior(.basedOnSize)
        .buttonStyle(.plain)
        .frame(width: 300)
        .frame(maxHeight: 360)
        .fixedSize(horizontal: false, vertical: true)
    }
}
