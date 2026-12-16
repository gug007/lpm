import SwiftUI

/// One agent at work: its project, its tab and how long it has been at it.
struct WorkerRow: View {
    let worker: WatchWorker
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(worker.project)
                .font(.headline)
                .lineLimit(1)
            HStack(alignment: .firstTextBaseline) {
                Text(worker.agent)
                    .lineLimit(2)
                Spacer(minLength: 4)
                if let elapsed = worker.elapsed(now) {
                    Text(elapsed)
                        .monospacedDigit()
                }
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
            if let asOf = WatchAge.asOf(worker.asOf, now) {
                Text(asOf)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
