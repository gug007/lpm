import SwiftUI

/// A word at the end of an agent's row, where a mark alone wouldn't say enough:
/// "1 shell", "Scheduled", "Limit · 2h".
struct AgentRowChip: View {
    let symbol: String
    let text: String
    let tint: Color

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: symbol)
                .imageScale(.small)
            Text(text)
                .monospacedDigit()
        }
        .font(.caption.weight(.medium))
        .foregroundStyle(tint)
        .lineLimit(1)
        .padding(.horizontal, 7)
        .padding(.vertical, 2)
        .background(tint.opacity(0.16), in: RoundedRectangle(cornerRadius: 6))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
    }
}

/// In place of a finished agent's check while it has something scheduled: it will
/// start on it by itself. The desktop's AgentScheduledChip.
struct AgentScheduledChip: View {
    static let label = "Scheduled"
    private static let tint = ActionTint("cyan")?.text ?? .cyan

    var body: some View {
        AgentRowChip(symbol: "clock", text: Self.label, tint: Self.tint)
    }
}
