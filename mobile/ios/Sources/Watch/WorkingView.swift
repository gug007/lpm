import SwiftUI

/// The agents at work, the longest at it first: the project, the agent's tab and for
/// how long.
struct WorkingView: View {
    @Environment(PhoneLink.self) private var phone

    var body: some View {
        TimelineView(.everyMinute) { context in
            let working = phone.working?.at(context.date)
            List {
                ForEach(working?.agents ?? []) { WorkerRow(worker: $0, now: context.date) }
                if let line = footer(working, context.date) {
                    Text(line)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle("Working")
    }

    private func footer(_ working: WatchWorking?, _ now: Date) -> String? {
        guard let working else { return "No agents at work." }
        guard let more = working.more else { return nil }
        let asOf = WatchAge.asOf(more.asOf, now).map { " \($0)." } ?? ""
        return (working.agents.isEmpty ? "\(more.count) at work." : "And \(more.count) more.") + asOf
    }
}
