import SwiftUI

/// Above what came in since the reader last looked.
struct ConversationNewDivider: View {
    var body: some View {
        HStack(spacing: 8) {
            Rectangle().fill(Color.blue).frame(height: 1)
            Text("New")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.blue)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("New since you last looked")
    }
}

/// Where a day starts: "Today", "Yesterday", or the date.
struct ConversationDayDivider: View {
    let day: Date

    private var label: String {
        let calendar = Calendar.current
        if calendar.isDateInToday(day) { return "Today" }
        if calendar.isDateInYesterday(day) { return "Yesterday" }
        let thisYear = calendar.isDate(day, equalTo: .now, toGranularity: .year)
        return thisYear
            ? day.formatted(.dateTime.weekday(.wide).month(.abbreviated).day())
            : day.formatted(.dateTime.month(.abbreviated).day().year())
    }

    var body: some View {
        ConversationRule(label: label, rule: 0.18, weight: .semibold, muted: false)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Above a prompt sent over an hour after what came before it: "2 hours later".
struct ConversationGapDivider: View {
    let hours: Int

    var body: some View {
        ConversationRule(label: gapLabel(hours: hours), rule: 0.09, weight: .medium, muted: true)
    }
}

/// A label centred on a rule across the list.
private struct ConversationRule: View {
    let label: String
    /// The rule's opacity of the text colour.
    let rule: Double
    let weight: Font.Weight
    let muted: Bool

    var body: some View {
        HStack(spacing: 10) {
            line
            Text(label)
                .font(.caption2.weight(weight))
                .foregroundStyle(muted ? .tertiary : .secondary)
                .fixedSize()
            line
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }

    private var line: some View {
        Rectangle().fill(Color.primary.opacity(rule)).frame(height: 1)
    }
}

/// The agent's context was compacted: it goes on from a summary of what's above.
struct ConversationCompacted: View {
    static let notice = "Conversation compacted"
    @ScaledMetric(relativeTo: .caption) private var size: CGFloat = 12.5

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: "arrow.down.and.line.horizontal.and.arrow.up")
                .foregroundStyle(.blue)
                .accessibilityHidden(true)
            Text("Context compacted.").fontWeight(.bold).foregroundStyle(.primary)
                + Text(" The agent now works from a summary of everything above.").foregroundStyle(.secondary)
        }
        .font(.system(size: size))
        .padding(.vertical, 9)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.blue.opacity(0.09), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}
