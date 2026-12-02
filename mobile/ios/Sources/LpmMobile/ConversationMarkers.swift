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
        Text(label)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 2)
            .accessibilityAddTraits(.isHeader)
    }
}
