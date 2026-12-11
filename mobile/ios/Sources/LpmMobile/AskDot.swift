import SwiftUI

/// The amber dot of who waits on an answer.
struct AskDot: View {
    var body: some View {
        Circle()
            .fill(Color.orange)
            .frame(width: 7, height: 7)
            .padding(3)
            .background(Color.orange.opacity(0.18), in: Circle())
            .accessibilityHidden(true)
    }
}
