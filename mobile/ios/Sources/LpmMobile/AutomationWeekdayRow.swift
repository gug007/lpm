import SwiftUI

/// The days a weekly automation runs on, one tap each.
struct AutomationWeekdayRow: View {
    @Binding var days: [String]

    private static let letters = ["mon": "M", "tue": "T", "wed": "W", "thu": "T", "fri": "F", "sat": "S", "sun": "S"]
    private static let names = ["mon": "Monday", "tue": "Tuesday", "wed": "Wednesday", "thu": "Thursday",
                                "fri": "Friday", "sat": "Saturday", "sun": "Sunday"]

    var body: some View {
        HStack(spacing: 8) {
            ForEach(WEEKDAYS, id: \.self) { day in
                let on = days.contains(day)
                Button {
                    if on { days.removeAll { $0 == day } } else { days.append(day) }
                } label: {
                    Text(Self.letters[day] ?? "?")
                        .font(.subheadline.weight(.semibold))
                        .frame(width: 34, height: 34)
                        .background(on ? Color.accentColor : Color(.secondarySystemFill))
                        .foregroundStyle(on ? Color.white : Color.primary)
                        .clipShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Self.names[day] ?? day)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .frame(maxWidth: .infinity)
        .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
    }
}
