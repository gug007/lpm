import SwiftUI
import WatchKit

/// Words for a button that takes them ("Reply", "Tell Claude…"): dictated,
/// scribbled or typed in the field, or one of the suggestions in a tap.
struct WrittenAnswerView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss
    let item: WatchItem
    let button: WatchButton
    let onSent: () -> Void

    @State private var text = ""
    @State private var sending = false
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                TextField(button.placeholder.isEmpty ? "Answer…" : button.placeholder, text: $text)
                    .onSubmit { send(text) }
                ForEach(button.suggestions, id: \.self) { words in
                    Button(words) { send(words) }
                }
                if sending {
                    ProgressView()
                }
                if let problem {
                    Text(problem)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
            }
        }
        .navigationTitle(button.title)
        .disabled(sending)
    }

    private func send(_ words: String) {
        let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty, !sending else { return }
        sending = true
        problem = nil
        Task {
            let failure = await phone.answer(item, button, text: words)
            sending = false
            if let failure {
                problem = failure
                WKInterfaceDevice.current().play(.failure)
            } else {
                WKInterfaceDevice.current().play(.success)
                dismiss()
                onSent()
            }
        }
    }
}
