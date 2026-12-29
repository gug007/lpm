import SwiftUI

/// What the mark on a meter's bar means, drawn beside the limit's name: the share even
/// use would have taken by now. Where the words don't fit, the number stands alone. The
/// meter reads it out with the rest.
struct UsageEvenPace: View {
    let percent: Int
    let dim: Bool

    var body: some View {
        HStack(spacing: 6) {
            Capsule()
                .fill(Color.primary)
                .frame(width: 2, height: 11)
                .opacity(dim ? 0.4 : 1)
            ViewThatFits(in: .horizontal) {
                Text("Even pace: \(percent)%")
                Text("\(percent)%")
            }
            .font(.caption)
            .monospacedDigit()
            .foregroundStyle(.secondary)
            .lineLimit(1)
        }
        .accessibilityHidden(true)
    }
}
