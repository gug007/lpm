import SwiftUI

/// Over what a run has said so far: how long it has been at it, or that it's
/// stopping, and what there is to know about that.
struct AutomationRunLine: View {
    let here: AutomationRunHere
    var note: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                if here.stopping {
                    Circle().fill(Color.secondary).frame(width: 7, height: 7)
                } else {
                    ProgressView().controlSize(.small)
                }
                TimelineView(.periodic(from: .now, by: 60)) { context in
                    Text(here.stopping ? "Stopping…" : automationRunningFor(here.since, now: context.date))
                }
            }
            if let note { Text(note).fixedSize(horizontal: false, vertical: true) }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }
}
