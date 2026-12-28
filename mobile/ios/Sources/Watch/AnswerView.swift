import SwiftUI
import WatchKit

/// An item opened from the list: what it asks, then its buttons. A press
/// goes to the Mac through the iPhone; then a moment of "Sent", or why not, and
/// back to the list.
struct AnswerView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss
    let item: WatchItem

    @State private var pressed: String?
    @State private var writing: WatchButton?
    @State private var problem: String?
    @State private var done: AnswerOutcome?

    var body: some View {
        Group {
            if let done {
                AnswerOutcomeView(outcome: done, to: item.from) { dismiss() }
            } else {
                ScrollViewReader { scroller in
                    content.onChange(of: problem) { _, problem in
                        if problem != nil { withAnimation { scroller.scrollTo(Self.problemId) } }
                    }
                }
            }
        }
        .sheet(item: $writing) { button in
            NavigationStack {
                WrittenAnswerView(item: item, button: button) { dismiss() }
            }
        }
    }

    private static let problemId = "problem"

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                ItemLabel(item: item)
                Text(item.headline)
                    .font(.headline)
                if !item.details.isEmpty {
                    ItemDetails(item: item)
                }
                if let problem {
                    Text(problem)
                        .font(.footnote)
                        .foregroundStyle(.red)
                        .id(Self.problemId)
                }
                if phone.asksAnother(item) {
                    Text(WatchQuestion.changed)
                        .font(.footnote)
                        .foregroundStyle(.red)
                    Button("Back to list") { dismiss() }
                } else if item.buttons.isEmpty {
                    Text("Answer it on your iPhone.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                } else {
                    AnswerButtons(item: item, pressed: pressed) { button in
                        if button.written { writing = button } else { press(button) }
                    }
                }
            }
        }
    }

    private func press(_ button: WatchButton) {
        pressed = button.id
        problem = nil
        Task {
            let outcome = await phone.answer(item, button, text: nil)
            pressed = nil
            switch outcome {
            case .sent:
                WKInterfaceDevice.current().play(.success)
                done = outcome
            case .notSent:
                WKInterfaceDevice.current().play(.failure)
                done = outcome
            case .retry(let reason):
                WKInterfaceDevice.current().play(.failure)
                problem = reason
            }
        }
    }
}
