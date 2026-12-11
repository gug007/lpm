import SwiftUI

/// Back to the end of a list the reader scrolled up from, with how many entries came
/// in since they left it and the newest of them.
struct JumpToEndButton: View {
    let count: Int
    /// The newest entry, in a few words.
    var newest: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: "arrow.down")
                if count > 0 {
                    (Text("\(count) new").monospacedDigit()
                        + Text(words.map { " · \($0)" } ?? "").fontWeight(.regular).foregroundStyle(.secondary))
                        .lineLimit(1)
                }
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
        .accessibilityValue(spoken)
    }

    private var words: String? { newest.flatMap { $0.isEmpty ? nil : $0 } }

    private var spoken: String {
        count > 0 ? ["\(count) new", words].compactMap { $0 }.joined(separator: ": ") : ""
    }
}
