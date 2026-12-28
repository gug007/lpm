import SwiftUI

extension AgentDialog {
    /// How much of its start, and how many of its answers, its terminal has no room to
    /// draw; nil for a question that shows whole.
    var cutOff: String? {
        let parts = [
            folded > 0 ? "The start is cut off: \(conversationCount(folded, "more line", "more lines")) above." : nil,
            unlisted > 0 ? "\(conversationCount(unlisted, "more answer is", "more answers are")) in the terminal." : nil,
        ].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " ")
    }
}

/// Says how much of a question its terminal has no room to draw. The desktop's
/// ConversationAskFolded.
struct ConversationAskFolded: View {
    let cutOff: String

    var body: some View {
        Text(cutOff)
            .font(.footnote)
            .foregroundStyle(.orange)
    }
}

extension View {
    /// Sets `shows` once `dialog` stays cut off: the Mac makes room for the whole
    /// question almost at once, where it can. On the card, as an empty view runs no task.
    func waitsForRoom(_ dialog: AgentDialog?, shows: Binding<Bool>) -> some View {
        task(id: dialog?.cutOff != nil) {
            shows.wrappedValue = false
            guard dialog?.cutOff != nil else { return }
            try? await Task.sleep(for: .seconds(1.5))
            shows.wrappedValue = !Task.isCancelled
        }
    }
}
