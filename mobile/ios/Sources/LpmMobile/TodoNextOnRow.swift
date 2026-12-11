import SwiftUI

/// The day a to-do waits for: any day, one of a few near ones, or one picked from
/// a calendar.
struct TodoNextOnRow: View {
    /// "YYYY-MM-DD", or "" for any day.
    let day: String
    /// Its day was today, so the Mac has already moved it to the top.
    var cameToday = false
    let onPick: (String) -> Void

    @State private var picking = false

    var body: some View {
        let choices = TodoDay.choices()
        let picked = TodoDay.picked(day, from: choices)
        Menu {
            choice(TodoDay.any, on: day.isEmpty && !cameToday) { onPick("") }
            Section {
                ForEach(choices) { item in
                    choice(item.title, date: TodoDay.full(item.day), on: item == picked) { onPick(item.day) }
                }
            }
            choice("Pick a day…", on: !day.isEmpty && picked == nil) { picking = true }
        } label: {
            HStack(spacing: 4) {
                Text("Next on").foregroundStyle(Color.primary)
                Spacer()
                Text(value).multilineTextAlignment(.trailing)
                Image(systemName: "chevron.up.chevron.down").imageScale(.small)
            }
            .foregroundStyle(Color.secondary)
            .contentShape(Rectangle())
        }
        .menuOrder(.fixed)
        .accessibilityLabel("Next on")
        .accessibilityValue(value)
        .sheet(isPresented: $picking) {
            TodoDaySheet(day: day, onPick: onPick)
        }
    }

    private var value: String {
        if day.isEmpty { return cameToday ? TodoDay.today : TodoDay.any }
        return TodoDay.full(day)
    }

    private func choice(_ title: String, date: String? = nil, on: Bool, pick: @escaping () -> Void) -> some View {
        Toggle(isOn: Binding(get: { on }, set: { _ in pick() })) {
            Text(title)
            if let date { Text(date) }
        }
    }
}
