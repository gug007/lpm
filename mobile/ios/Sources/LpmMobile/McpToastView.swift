import SwiftUI

/// What an MCP server change says, and a button for what it left to do.
struct McpToastView: View {
    let toast: McpToast
    let onDone: () -> Void

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: toast.failed ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                .foregroundStyle(toast.failed ? Color.orange : Color.green)
            VStack(alignment: .leading, spacing: 2) {
                Text(toast.text)
                    .fontWeight(toast.detail == nil ? .regular : .semibold)
                    .foregroundStyle(.white)
                    .lineLimit(8)
                if let detail = toast.detail {
                    Text(detail)
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.75))
                }
                if !toast.actions.isEmpty {
                    FlowLayout(spacing: 8) {
                        ForEach(toast.actions.indices, id: \.self) { button(toast.actions[$0], first: $0 == 0) }
                    }
                    .padding(.top, 8)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .font(.footnote)
        .padding(.horizontal, 14)
        .padding(.vertical, toast.detail == nil ? 9 : 12)
        .background(.black.opacity(0.85), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(.white.opacity(0.15)))
    }

    private func button(_ action: McpToastAction, first: Bool) -> some View {
        Button {
            onDone()
            action.run()
        } label: {
            Text(action.label)
                .fontWeight(.semibold)
                .foregroundStyle(first ? .black : .white)
                .padding(.horizontal, 12)
                .padding(.vertical, 5)
                .background(.white.opacity(first ? 1 : 0.2), in: Capsule())
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
