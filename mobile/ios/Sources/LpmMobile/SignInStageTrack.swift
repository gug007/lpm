import SwiftUI

/// Where a sign-in is on its way, as the Mac's card shows it: the steps done in
/// green, the one it's on in bold, and what's left.
struct SignInStageTrack: View {
    let track: SignInTrack

    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(track.labels.enumerated()), id: \.offset) { i, label in
                HStack(spacing: 5) {
                    Circle()
                        .fill(dot(i))
                        .frame(width: 7, height: 7)
                    Text(label)
                        .font(.caption2.weight(i == track.at ? .semibold : .medium))
                        .foregroundStyle(i == track.at ? .primary : .secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
                if i < track.labels.count - 1 {
                    Rectangle()
                        .fill(i < track.at ? Color.green.opacity(0.5) : Color.secondary.opacity(0.25))
                        .frame(minWidth: 6, maxWidth: .infinity, maxHeight: 1)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Sign-in progress: step \(track.at + 1) of \(track.labels.count), \(track.labels[track.at])")
    }

    private func dot(_ i: Int) -> Color {
        if i < track.at { return .green }
        return i == track.at ? .primary : .secondary.opacity(0.4)
    }
}
