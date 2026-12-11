import SwiftUI

/// A turn the plan's limit stopped only until it resets: Claude waits, and then goes on
/// by itself. It can be told not to, or go on now on another account, as the desktop's
/// card offers (ConversationLimitWait.tsx).
struct ConversationLimitWait: View {
    @Environment(AppModel.self) private var model
    /// Claude's line for the limit it hit.
    let text: String
    /// When Claude goes on by itself: "at 4am"; nil once it did.
    let when: String?
    var move: ConversationLimitMove?
    let terminal: String
    let onShowTerminal: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(when.map { "Claude will continue by itself \($0)" }
                    ?? "Claude went on by itself once the limit reset", systemImage: "clock")
                .font(.subheadline.weight(.semibold))
                .labelStyle(ColoredIconLabel(color: .blue))
            Text(text)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .textSelection(.enabled)
            if when != nil { next.padding(.top, 4) }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.blue.opacity(0.09), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    @ViewBuilder
    private var next: some View {
        if let move {
            ConversationLimitActions(move: move, instead: .init(label: "Don't Continue", run: stay), always: true,
                                     onShowTerminal: onShowTerminal)
        } else {
            HStack(spacing: 12) {
                Button("Don't Continue", action: stay)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .controlSize(.small)
                Button("Show Terminal", action: onShowTerminal)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
        }
    }

    /// Claude drops its wait on Esc, and stays at its prompt.
    private func stay() { model.input(terminal, "\u{1b}") }
}
