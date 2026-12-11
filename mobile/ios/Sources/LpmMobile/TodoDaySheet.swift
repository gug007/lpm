import SwiftUI

/// A calendar for the day a to-do waits for, from today on.
struct TodoDaySheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var date: Date
    private let onPick: (String) -> Void

    init(day: String, onPick: @escaping (String) -> Void) {
        _date = State(initialValue: max(RecapDates.date(day) ?? .now, .now))
        self.onPick = onPick
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                DatePicker("Next on", selection: $date, in: Calendar.current.startOfDay(for: .now)...,
                           displayedComponents: .date)
                    .datePickerStyle(.graphical)
                    .labelsHidden()
                    .padding(.horizontal)
            }
            .scrollBounceBehavior(.basedOnSize)
            .navigationTitle("Next on")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        onPick(RecapDates.day(date))
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.height(460), .large])
        .presentationBackground(Color(.systemBackground))
    }
}
