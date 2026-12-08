import SwiftUI

/// Entries that came together, on one card: a header after `icon` that says what they
/// are, then their rows, unless it's folded to its header (`open`).
struct ConversationGroupCard<Header: View, Rows: View>: View {
    let icon: String
    var open: Binding<Bool>? = nil
    @ViewBuilder let header: () -> Header
    @ViewBuilder let rows: () -> Rows

    var body: some View {
        VStack(spacing: 0) {
            ConversationCardHeading(icon: icon, open: open, header: header)
            if open?.wrappedValue != false { rows() }
        }
        .background(Color.primary.opacity(0.05))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
