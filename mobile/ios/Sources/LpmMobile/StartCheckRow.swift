import SwiftUI

/// One thing a start is missing: what was found, and the button that sorts it
/// out with the command it runs on the Mac.
struct StartCheckRow: View {
    let item: StartItem
    let busy: Bool
    let onFix: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(item.title).fontWeight(.medium)
                Text(item.started ? "Started in a tab. This goes away once it's done." : item.detail)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if let command = item.command {
                    Text(command).font(.caption.monospaced()).foregroundStyle(.secondary)
                }
            }
            .textSelection(.enabled)
            Spacer(minLength: 0)
            if busy {
                ProgressView()
            } else if let action = item.action {
                Button(item.started ? "Run again" : action, action: onFix)
                    .buttonStyle(.bordered)
                    .controlSize(.small)
            }
        }
        .padding(.vertical, 2)
    }
}
