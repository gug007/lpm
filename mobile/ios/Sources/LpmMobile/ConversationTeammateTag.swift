import SwiftUI

/// How a teammate's turn went, by its shape as well as its colour: "Finished" with a
/// check in green, "Stopped" with a cross in red, "Idle" in grey. A plain message has
/// no tag.
struct ConversationTeammateTag: View {
    let state: ConversationTeammateMessage.State

    var body: some View {
        if let (label, symbol, tint) = look {
            HStack(spacing: 3) {
                if let symbol {
                    Image(systemName: symbol).font(.system(size: 9, weight: .bold)).accessibilityHidden(true)
                }
                Text(label)
            }
            .font(.caption2.weight(.medium))
            .foregroundStyle(tint)
            .padding(.horizontal, 6)
            .padding(.vertical, 1)
            .background(tint.opacity(0.12), in: Capsule())
            .fixedSize()
        }
    }

    private var look: (String, String?, Color)? {
        switch state {
        case .finished: ("Finished", "checkmark", .green)
        case .failed: ("Stopped", "xmark", .red)
        case .idle: ("Idle", nil, .secondary)
        case .message: nil
        }
    }
}
