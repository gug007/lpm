import SwiftUI

/// The Stats screen's latest sessions, each with what it used and cost.
struct StatsSessionsCard: View {
    let sessions: [UsageSession]
    let days: Int
    let machineNames: [String: String]
    let localNames: Bool

    private static let cap = 10

    var body: some View {
        StatsSectionCard(title: "Recent sessions") {
            if sessions.isEmpty {
                StatsEmptyRow(text: "Nothing in \(usagePeriodLabel(days))")
            } else {
                VStack(spacing: 0) {
                    ForEach(Array(sessions.prefix(Self.cap).enumerated()), id: \.offset) { index, session in
                        if index > 0 { Divider() }
                        StatsSessionRow(session: session, machineName: session.machine.flatMap { machineNames[$0] },
                                        local: session.machine.map { $0 == "local" } ?? localNames)
                            .padding(.vertical, 8)
                    }
                }
            }
        }
    }
}
