import SwiftUI

/// How long an agent has been at it: a running clock while it works or waits —
/// the only reading that stays current between updates — and, once it stopped,
/// the time it took in the widget's short form. Out of date, the clock stops at
/// `asOf`, when the Mac was last heard from.
struct AgentLiveElapsed: View {
    let agent: LiveSnapshot.Agent
    let asOf: Date?

    var body: some View {
        if let start = agent.startedAt {
            switch agent.agentState {
            case .working where asOf == nil, .needsYou where asOf == nil:
                Text(timerInterval: start...Date.distantFuture, countsDown: false)
                    .monospacedDigit()
                    .multilineTextAlignment(.trailing)
            default:
                let end = agent.finishedAt ?? asOf ?? Date()
                Text(shortDuration(millis: Int(end.timeIntervalSince(start) * 1000)))
                    .monospacedDigit()
            }
        }
    }
}
