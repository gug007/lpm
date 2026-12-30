import SwiftUI

/// Something to know about a server, in amber, and the way out of it. The desktop's
/// McpSecretNote and McpBlockedNote.
struct McpNote: View {
    let text: String
    var action: String?
    var onAction: () -> Void = {}

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(text, systemImage: "exclamationmark.triangle.fill")
                .foregroundStyle(Color.orange)
                .fixedSize(horizontal: false, vertical: true)
            if let action {
                Button(action, action: onAction)
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                    .tint(.orange)
            }
        }
        .font(.footnote)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
