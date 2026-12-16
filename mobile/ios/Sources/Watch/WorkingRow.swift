import SwiftUI

/// "2 working", above the list: how many agents are at work, and how long ago that was
/// when the iPhone hasn't heard since.
struct WorkingRow: View {
    let working: WatchWorking

    var body: some View {
        TimelineView(.everyMinute) { context in
            HStack(spacing: 6) {
                Image(systemName: "circle.dotted")
                    .foregroundStyle(.blue)
                VStack(alignment: .leading) {
                    Text("\(working.count) working")
                        .font(.footnote.weight(.semibold))
                    if let asOf = working.asOf.flatMap({ WatchAge.asOf($0, context.date) }) {
                        Text(asOf)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}
