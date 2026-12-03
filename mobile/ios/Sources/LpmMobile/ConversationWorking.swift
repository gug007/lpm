import SwiftUI

/// What the agent is at in its live turn, as the desktop's Working line reads it
/// (activity.ts): thinking while its newest entry is a thought, else its newest
/// call still running ("Running npm test"). Nil when neither says.
struct WorkingActivity: Equatable {
    let verb: String
    var subject = ""
    var code = false

    static func of(_ items: [ConversationItem]) -> WorkingActivity? {
        if items.last?.tool?.isThought == true { return WorkingActivity(verb: "Thinking") }
        guard let tool = ConversationAsk.waitingStep(items)?.tool else { return nil }
        if tool.isThought { return WorkingActivity(verb: "Thinking") }
        return WorkingActivity(verb: tool.verb, subject: tool.subject, code: tool.code)
    }
}

/// The agent at work under its newest entry: what it's at and for how long, as the
/// desktop shows it (ConversationWorking.tsx).
struct ConversationWorkingLine: View {
    let agent: ProjectAgentRow
    let activity: WorkingActivity?

    var body: some View {
        HStack(spacing: 6) {
            ConversationWorkingMark(provider: agent.provider)
            Text(activity?.verb ?? AgentState.working.label)
                .fontWeight(.semibold)
                .modifier(ConversationSheen())
                .lineLimit(1)
                .layoutPriority(1)
            if let activity, !activity.subject.isEmpty {
                Text(activity.subject)
                    .font(activity.code ? .system(.subheadline, design: .monospaced) : .subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            if let since = agent.since {
                HStack(spacing: 0) {
                    Text("· ").accessibilityHidden(true)
                    ElapsedText(since: since, until: agent.until)
                }
                .foregroundStyle(.secondary)
                .fixedSize()
                .layoutPriority(1)
            }
        }
        .font(.subheadline)
        .accessibilityElement(children: .combine)
    }
}

/// The desktop's sheen on the Working line: one slow pass of light over the verb,
/// then a rest, in the text's own grays.
private struct ConversationSheen: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        if reduceMotion {
            content.foregroundStyle(.secondary)
        } else {
            content
                .foregroundStyle(.secondary)
                .overlay(alignment: .leading) {
                    GeometryReader { geo in
                        LinearGradient(stops: [
                            .init(color: .primary.opacity(0), location: 0.42),
                            .init(color: .primary, location: 0.5),
                            .init(color: .primary.opacity(0), location: 0.58),
                        ], startPoint: .leading, endPoint: .trailing)
                            .frame(width: geo.size.width * 2.5)
                            .phaseAnimator(SheenPhase.allCases) { band, phase in
                                band.offset(x: phase == .before ? -geo.size.width * 1.5 : 0)
                            } animation: { phase in
                                switch phase {
                                case .before: nil
                                case .across: .easeInOut(duration: 1.7)
                                case .resting: .linear(duration: 0.9)
                                }
                            }
                    }
                    .mask { content }
                    .allowsHitTesting(false)
                }
        }
    }
}

private enum SheenPhase: CaseIterable {
    case before, across, resting
}
