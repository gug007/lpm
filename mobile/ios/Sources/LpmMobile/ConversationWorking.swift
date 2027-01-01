import SwiftUI

/// What the agent is at in its live turn, as the desktop's Working line reads it
/// (activity.ts): thinking while its newest entry is a thought, else its newest
/// call still running ("Running npm test"). Nil when neither says.
struct WorkingActivity: Equatable {
    let verb: String
    var subject = ""
    var code = false
    /// It's running a command, whose row counts its own time.
    var command = false

    /// Claude sums up the conversation, which only its screen says (ConversationHeld).
    static let compacting = WorkingActivity(verb: "Compacting", subject: "the conversation to free up context")

    static func of(_ items: [ConversationItem]) -> WorkingActivity? {
        if items.last?.tool?.isThought == true { return WorkingActivity(verb: "Thinking") }
        guard let tool = ConversationAsk.waitingStep(items)?.tool else { return nil }
        if tool.isThought { return WorkingActivity(verb: "Thinking") }
        if tool.agent != nil { return waitingOnAgents(items, subject: tool.subject) }
        return WorkingActivity(verb: tool.verb, subject: tool.subject, code: tool.code, command: tool.what == "run")
    }

    /// Claude only waits while its agents work: "Waiting on 3 agents", or on the one.
    private static func waitingOnAgents(_ items: [ConversationItem], subject: String) -> WorkingActivity {
        var n = 0
        for item in items.reversed() {
            if item.startsTurn { break }
            if let tool = item.tool, let run = tool.agent, !run.ended, tool.state == .running { n += 1 }
        }
        let on = n > 1 ? "on \(n) agents" : subject.isEmpty ? "on an agent" : "on \(subject)"
        return WorkingActivity(verb: "Waiting", subject: on)
    }

    /// What the live turn has written so far, as the terminal's "↓ 7.1k tokens"
    /// counts it: kept on the entry that opened the turn, nil until then.
    static func tokens(_ items: [ConversationItem]) -> Int? {
        guard let opened = items.last(where: \.startsTurn),
              let written = opened.turn?.tokens?.outputTokens, written > 0 else { return nil }
        return written
    }
}

/// The agent at work under its newest entry: what it's at, for how long and what it
/// has written so far, as the desktop shows it (ConversationWorking.tsx). A command has
/// a time of its own on its row, so the turn's says that it's that.
struct ConversationWorkingLine: View {
    let agent: ProjectAgentRow
    let activity: WorkingActivity?
    var tokens: Int?

    var body: some View {
        HStack(spacing: 6) {
            ConversationWorkingMark(provider: agent.provider)
            ConversationWave(verb: activity?.verb ?? AgentState.working.label)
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
                    if activity?.command == true { Text("turn ") }
                    ElapsedText(since: since, until: agent.until)
                }
                .foregroundStyle(.secondary)
                .fixedSize()
                .layoutPriority(1)
            }
            if let tokens {
                HStack(spacing: 0) {
                    Text("· ↓ ").accessibilityHidden(true)
                    Text(tokensLabel(tokens)).monospacedDigit()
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

/// The desktop's wave on the Working line: each letter of the verb brightens in
/// turn, in the text's own grays, one wave per breath of the mark beside it.
private struct ConversationWave: View {
    @StillMotion private var stillMotion
    @State private var start = Date.now
    let verb: String

    var body: some View {
        let label = Text(verbatim: verb).fontWeight(.semibold)
        if stillMotion {
            label.foregroundStyle(.secondary)
        } else {
            label
                .foregroundStyle(.secondary)
                .overlay(alignment: .leading) {
                    TimelineView(.animation(minimumInterval: 1.0 / 30)) { context in
                        lit(at: context.date.timeIntervalSince(start))
                    }
                    .accessibilityHidden(true)
                    .allowsHitTesting(false)
                }
        }
    }

    /// The verb again in the primary color, each letter as strong as the wave is on it.
    private func lit(at time: TimeInterval) -> Text {
        verb.enumerated().reduce(Text(verbatim: "")) { line, letter in
            line + Text(verbatim: String(letter.element))
                .fontWeight(.semibold)
                .foregroundStyle(Color.primary.opacity(Self.level(at: time, letter: letter.offset)))
        }
    }

    /// The first letter peaks as the mark reaches full size (0.9 s into its 1.8 s
    /// breath); each next letter 0.06 s later, rising over 14% of the cycle and
    /// falling by 40%, as the desktop's `conversation-wave` keyframes do.
    static func level(at time: TimeInterval, letter: Int) -> Double {
        let cycle = 1.8
        let since = time - 0.65 - Double(letter) * 0.06
        let phase = (since.truncatingRemainder(dividingBy: cycle) + cycle).truncatingRemainder(dividingBy: cycle) / cycle
        if phase < 0.14 { return UnitCurve.easeInOut.value(at: phase / 0.14) }
        if phase < 0.4 { return 1 - UnitCurve.easeInOut.value(at: (phase - 0.14) / 0.26) }
        return 0
    }
}
