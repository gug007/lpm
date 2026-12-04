import SwiftUI

/// The page a step made or changed, after its line's chevron, a control of its own:
/// Open, in the browser. The desktop's ConversationStepLink.
struct ConversationStepLink: View {
    @Environment(\.openURL) private var openURL
    let url: URL
    /// What the page is, for a screen reader: the step's subject.
    let name: String

    var body: some View {
        Button { openURL(url) } label: {
            HStack(spacing: 3) {
                Text("Open")
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 9, weight: .semibold))
                    .accessibilityHidden(true)
            }
            .font(.caption.weight(.medium))
            .foregroundStyle(.tint)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(.tint.opacity(0.12), in: Capsule())
            .padding(.leading, 8)
            .frame(minWidth: 44, minHeight: 24, alignment: .trailing)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name.isEmpty ? "Open" : "Open \(name)")
    }
}
