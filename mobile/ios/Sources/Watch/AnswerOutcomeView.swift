import SwiftUI

/// What became of a press: "Sent to Claude" for a moment before the list, or
/// "Not sent" and why, with the way back, once nothing is left to press.
struct AnswerOutcomeView: View {
    let outcome: AnswerOutcome
    /// Who it went to: the agent or the automation.
    let to: String
    let onDone: () -> Void

    private var sent: Bool { outcome == .sent }

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Image(systemName: sent ? "checkmark.circle.fill" : "exclamationmark.triangle")
                    .font(.system(size: 40))
                    .foregroundStyle(sent ? .green : .orange)
                    .accessibilityHidden(true)
                Text(sent ? (to.isEmpty ? "Sent" : "Sent to \(to)") : "Not sent")
                    .font(.title3.weight(.semibold))
                if case .notSent(let reason) = outcome {
                    Text(reason)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Button("Back to list", action: onDone)
                }
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
        }
        .task {
            guard sent else { return }
            try? await Task.sleep(for: .seconds(1))
            onDone()
        }
    }
}
