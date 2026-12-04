import SwiftUI

/// The preview Claude draws beside a question's options, the highlighted one's,
/// as it draws it — the desktop's ConversationAskPreview.
struct ConversationAskPreview: View {
    let rows: [String]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Text(rows.joined(separator: "\n"))
                .font(.custom("Menlo", size: 12))
                .foregroundStyle(.secondary)
                .fixedSize()
                .textSelection(.enabled)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.03), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .strokeBorder(Color.primary.opacity(0.12))
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Preview")
    }
}
