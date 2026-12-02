import SwiftUI

/// Back to the end of a list the reader scrolled up from, with how many entries came
/// in since they left it.
struct JumpToEndButton: View {
    let count: Int
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: "arrow.down")
                if count > 0 { Text("\(count) new").monospacedDigit() }
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(.primary)
            .padding(.horizontal, count > 0 ? 13 : 0)
            .frame(minWidth: 36, minHeight: 36)
            .background(.regularMaterial, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.primary.opacity(0.08)))
            .shadow(color: .black.opacity(0.25), radius: 8, y: 3)
            .padding(4)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Scroll to Latest")
        .accessibilityValue(count > 0 ? "\(count) new" : "")
    }
}
