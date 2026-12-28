import SwiftUI

/// Above what came in since the reader last looked.
struct ConversationNewDivider: View {
    var body: some View {
        HStack(spacing: 8) {
            Rectangle().fill(Color.blue.opacity(0.5)).frame(height: 1)
            Text("New")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.blue)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("New since you last looked")
    }
}

/// Where a day starts: "Today", "Yesterday", or the date.
struct ConversationDayDivider: View {
    let day: Date

    static func label(_ day: Date, now: Date, calendar: Calendar = .current) -> String {
        if calendar.isDate(day, inSameDayAs: now) { return "Today" }
        if let yesterday = calendar.date(byAdding: .day, value: -1, to: now),
           calendar.isDate(day, inSameDayAs: yesterday) { return "Yesterday" }
        let thisYear = calendar.isDate(day, equalTo: now, toGranularity: .year)
        return thisYear
            ? day.formatted(.dateTime.weekday(.wide).month(.abbreviated).day())
            : day.formatted(.dateTime.month(.abbreviated).day().year())
    }

    var body: some View {
        TimelineView(MidnightSchedule()) { context in
            ConversationRule(label: Self.label(day, now: context.date))
                .accessibilityAddTraits(.isHeader)
        }
    }
}

/// The start of today, then of each day after it: words that name a day change there.
struct MidnightSchedule: TimelineSchedule {
    func entries(from startDate: Date, mode: TimelineScheduleMode) -> UnfoldFirstSequence<Date> {
        let calendar = Calendar.current
        return sequence(first: calendar.startOfDay(for: startDate)) { day in
            calendar.date(byAdding: .day, value: 1, to: day).map(calendar.startOfDay(for:))
        }
    }
}

/// Above a prompt sent over an hour after what came before it: "2 hours later".
struct ConversationGapDivider: View {
    let hours: Int

    var body: some View {
        ConversationRule(label: gapLabel(hours: hours), faint: true)
    }
}

/// A label centred on a rule across the list; a faint one, lighter, for a gap.
private struct ConversationRule: View {
    let label: String
    var faint = false

    var body: some View {
        HStack(spacing: 10) {
            line
            Text(label)
                .font(.caption2.weight(faint ? .medium : .semibold))
                .foregroundStyle(faint ? .tertiary : .secondary)
                .fixedSize()
            line
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }

    private var line: some View {
        Rectangle().fill(Color.primary.opacity(faint ? 0.09 : 0.18)).frame(height: 1)
    }
}

/// The agent's context was compacted: it goes on from a summary of what's above. The
/// newest one ends in how much of the window is left now, which opens the meter's card.
struct ConversationCompacted: View {
    @ScaledMetric(relativeTo: .caption) private var size: CGFloat = 12.5
    var meter: ConversationMeter?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "arrow.down.and.line.horizontal.and.arrow.up")
                    .foregroundStyle(.blue)
                    .accessibilityHidden(true)
                Text("Context compacted.").fontWeight(.bold).foregroundStyle(.primary)
                    + Text(" The agent now works from a summary of everything above.").foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
            if let meter {
                ConversationMeterButton(meter: meter) { Text("\(meter.usage.left)% left now") }
                    .fontWeight(.semibold)
                    .buttonStyle(.plain)
                    .foregroundStyle(.blue)
                    .fixedSize()
            }
        }
        .font(.system(size: size))
        .padding(.vertical, 9)
        .padding(.horizontal, 12)
        .background(Color.blue.opacity(0.09), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
