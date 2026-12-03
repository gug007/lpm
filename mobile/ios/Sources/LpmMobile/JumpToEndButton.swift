import SwiftUI

/// What the button back to the end says beyond how many entries came in.
enum JumpNote: Equatable {
    /// The agent is waiting on the reader, asking this when the Mac can read it.
    case needsYou(question: String?)
    /// The newest entry, in a few words.
    case newest(String)
}

/// Back to the end of a list the reader scrolled up from, with how many entries came
/// in since they left it and the newest of them, or, amber, that the agent needs them.
struct JumpToEndButton: View {
    let count: Int
    var note: JumpNote?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            if case .needsYou(let question) = note {
                pill(tint: AgentState.needsYou.tint, padded: true) {
                    Image(systemName: "bell.fill")
                    (Text(AgentState.needsYou.label).fontWeight(.semibold)
                        + Text(question.map { " · \($0)" } ?? "").fontWeight(.regular))
                        .lineLimit(1)
                }
            } else {
                pill(tint: nil, padded: count > 0) {
                    Image(systemName: "arrow.down")
                    if count > 0 {
                        (Text("\(count) new").monospacedDigit()
                            + Text(newest.map { " · \($0)" } ?? "").fontWeight(.regular).foregroundStyle(.secondary))
                            .lineLimit(1)
                    }
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Scroll to Latest")
        .accessibilityValue(spoken)
    }

    private var newest: String? {
        if case .newest(let words) = note, !words.isEmpty { return words }
        return nil
    }

    private var spoken: String {
        switch note {
        case .needsYou(let question):
            return [AgentState.needsYou.label, question].compactMap { $0 }.joined(separator: ": ")
        default: return count > 0 ? ["\(count) new", newest].compactMap { $0 }.joined(separator: ": ") : ""
        }
    }

    private func pill<Content: View>(tint: Color?, padded: Bool,
                                     @ViewBuilder content: () -> Content) -> some View {
        HStack(spacing: 5) { content() }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(tint ?? .primary)
            .padding(.horizontal, padded ? 13 : 0)
            .frame(minWidth: 36, minHeight: 36)
            .background {
                Capsule().fill(.regularMaterial)
                Capsule().fill((tint ?? .clear).opacity(0.15))
            }
            .overlay(Capsule().strokeBorder((tint ?? .primary).opacity(tint == nil ? 0.08 : 0.35)))
            .shadow(color: .black.opacity(0.25), radius: 8, y: 3)
            .padding(4)
            .contentShape(Capsule())
    }
}
