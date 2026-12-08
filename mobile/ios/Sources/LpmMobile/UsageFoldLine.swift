import SwiftUI

/// The line the accounts not in use fold into: it opens them in place, then folds
/// them again.
struct UsageFoldLine: View {
    static let id = "fold"

    let folded: Int
    let expanded: Bool
    let toggle: () -> Void

    var body: some View {
        Button {
            withAnimation(.snappy(duration: 0.25)) { toggle() }
        } label: {
            HStack(spacing: 8) {
                Text(expanded ? "Show fewer" : "\(folded) more accounts")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Spacer(minLength: 4)
                Image(systemName: expanded ? "chevron.up" : "chevron.down")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.tertiary)
                    .frame(width: 12)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
