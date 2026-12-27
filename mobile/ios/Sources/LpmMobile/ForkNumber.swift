import SwiftUI

/// Set in front of a forked session's name: which fork of the conversation it is.
/// The original has none.
struct ForkNumber: View {
    let n: Int

    var body: some View {
        HStack(spacing: 2) {
            Image(systemName: "arrow.triangle.branch")
            Text("\(n)")
                .monospacedDigit()
        }
        .font(.caption2.weight(.medium))
        .opacity(0.85)
        .fixedSize()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Fork \(n)")
    }
}
