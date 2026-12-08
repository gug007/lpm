import SwiftUI

/// The agents card's top line is main's, Claude itself, as the terminal lists it
/// above its agents: filled while its chat is the one showing, with what it's at
/// unless the chat says it.
/// At its end, where there's room, how many agents work and are back, then the time
/// since the first was sent and the arrow that folds the card. A tap on main goes
/// back to its chat; the end folds (desktop ConversationTrayMain.tsx).
struct ConversationTrayMain: View {
    let step: String?
    let tally: String
    let since: Date?
    let current: Bool
    let wide: Bool
    let onMain: () -> Void
    let onFold: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            Button(action: onMain) {
                HStack(spacing: 6) {
                    Image(systemName: current ? "circle.fill" : "circle")
                        .font(.system(size: 7, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 12, height: 12)
                    Text("main")
                        .fontWeight(current ? .semibold : .regular)
                        .foregroundStyle(.primary)
                    if let step {
                        Text("· \(step)")
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 32, alignment: .leading)
                .padding(.leading, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(step.map { "main: \($0)" } ?? "main")
            .accessibilityAddTraits(current ? [.isButton, .isSelected] : .isButton)
            Button(action: onFold) {
                HStack(spacing: 6) {
                    if wide {
                        Text(tally).foregroundStyle(.secondary).lineLimit(1)
                    }
                    if let since {
                        ConversationStepClock(since: since, font: .caption, style: .secondary)
                    }
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .frame(minHeight: 32)
                .padding(.leading, 8)
                .padding(.trailing, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Hide the agents: \(tally)")
        }
        .background(current ? Color.primary.opacity(0.08) : .clear)
    }
}
