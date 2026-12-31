import SwiftUI

/// One error in a mini app's list: what it says and where, and on a tap its full
/// text and stack, as it would be sent.
struct ActionPageErrorRow: View {
    let error: ActionPageError
    let open: Bool
    let onToggle: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button(action: onToggle) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Image(systemName: "xmark.circle")
                        .foregroundStyle(.red)
                        .frame(width: 20)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(error.message).lineLimit(2)
                        if !error.request.isEmpty {
                            Text(error.shortRequest).font(.footnote).lineLimit(1)
                        }
                        Text([error.kind.label, error.place(short: true)].filter { !$0.isEmpty }
                            .joined(separator: " · "))
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if error.count > 1 {
                        Text("×\(error.count)").font(.footnote.monospacedDigit()).foregroundStyle(.secondary)
                    }
                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .rotationEffect(.degrees(open ? 90 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(open ? "Back to all errors" : "Shows this error, to fix only it")
            if open {
                Text(error.details)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .textSelection(.enabled)
                    .padding(.leading, 30)
            }
        }
        .padding(.horizontal, PanelRow.inset)
        .padding(.vertical, 10)
    }
}
