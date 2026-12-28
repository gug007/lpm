import SwiftUI

/// The agents and services that removing a copy would stop; nothing while it's idle.
struct CopyActivityLine: View {
    let copy: Project

    var body: some View {
        // A timeline with nothing in it would still take up a row.
        if activity(at: .now) != nil {
            TimelineView(.everyMinute) { context in
                if let activity = activity(at: context.date) {
                    Label(activity.text, systemImage: activity.agents.isEmpty ? "play.fill" : "sparkle")
                        .font(.subheadline)
                        .foregroundStyle(.orange)
                }
            }
        }
    }

    private func activity(at date: Date) -> CopyActivity? {
        CopyActivity(copy, now: Int(date.timeIntervalSince1970 * 1000))
    }
}
