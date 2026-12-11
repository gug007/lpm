import Foundation

/// The day a to-do waits for, "YYYY-MM-DD" on the phone's calendar: the ones its
/// menu offers, and how a list and a row say it.
enum TodoDay {
    static let any = "Any day"
    static let today = "Today"

    struct Choice: Identifiable, Equatable {
        let title: String
        let day: String

        var id: String { title }
    }

    static func choices(today: String = RecapDates.today()) -> [Choice] {
        [
            Choice(title: "Tomorrow", day: RecapDates.adding(1, to: today)),
            Choice(title: "Monday", day: RecapDates.adding(7 - RecapDates.weekdayIndex(today), to: today)),
            Choice(title: "In 2 weeks", day: RecapDates.adding(14, to: today)),
            Choice(title: "In a month", day: adding(.month, to: today)),
        ]
    }

    /// The one `day` is. On a Sunday both Tomorrow and Monday are the same day, and
    /// the first takes the check mark.
    static func picked(_ day: String, from choices: [Choice]) -> Choice? {
        choices.first { $0.day == day }
    }

    /// "Tue, Dec 29", for the picker.
    static func full(_ day: String, today: String = RecapDates.today(),
                     locale: Locale = .autoupdatingCurrent) -> String {
        text(day, .dateTime.weekday(.abbreviated).month(.abbreviated).day().locale(locale), today: today)
    }

    /// What a list shows in place of a waiting to-do's age; nil keeps the age. The
    /// Mac decides when a day has come, so only "Today" reads the phone's date.
    static func mark(_ todo: TodoItem, today: String = RecapDates.today(),
                     locale: Locale = .autoupdatingCurrent) -> (text: String, spoken: String)? {
        guard todo.status == .todo else { return nil }
        if !todo.nextOn.isEmpty {
            let said = { (style: Date.FormatStyle) in text(todo.nextOn, style.day().locale(locale), today: today) }
            return (said(.dateTime.month(.abbreviated)), "Next on \(said(.dateTime.month(.wide)))")
        }
        return todo.cameUp == today ? (Self.today, "Next on today") : nil
    }

    /// The year is added only once it's a year or more away.
    private static func text(_ day: String, _ style: Date.FormatStyle, today: String) -> String {
        guard let date = RecapDates.date(day) else { return day }
        return date.formatted(day >= adding(.year, to: today) ? style.year() : style)
    }

    private static func adding(_ unit: Calendar.Component, to day: String) -> String {
        RecapDates.date(day).flatMap { RecapDates.calendar.date(byAdding: unit, value: 1, to: $0) }
            .map(RecapDates.day) ?? day
    }
}
