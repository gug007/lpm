import SwiftUI
import WatchKit

/// A notification opened from the list: all it says, then its buttons. A press
/// goes to the Mac through the iPhone and, once it took, back to the list.
struct AnswerView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss
    let item: WatchItem

    @State private var pressed: String?
    @State private var writing: WatchButton?
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if !item.subtitle.isEmpty {
                    Text(item.subtitle)
                        .font(.footnote.weight(.semibold))
                }
                if !item.body.isEmpty {
                    Text(item.body)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                if let problem {
                    Text(problem)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
                ForEach(item.buttons) { button in
                    Button(role: button.destructive ? .destructive : nil) {
                        if button.written { writing = button } else { press(button) }
                    } label: {
                        HStack {
                            Text(button.title)
                            Spacer(minLength: 4)
                            if pressed == button.id {
                                ProgressView()
                                    .frame(width: 18, height: 18)
                            } else if button.written {
                                Image(systemName: "mic")
                            }
                        }
                    }
                    .disabled(pressed != nil)
                }
            }
        }
        .navigationTitle(item.title)
        .sheet(item: $writing) { button in
            NavigationStack {
                WrittenAnswerView(item: item, button: button) { dismiss() }
            }
        }
    }

    private func press(_ button: WatchButton) {
        pressed = button.id
        problem = nil
        Task {
            let failure = await phone.answer(item, button, text: nil)
            pressed = nil
            if let failure {
                problem = failure
                WKInterfaceDevice.current().play(.failure)
            } else {
                WKInterfaceDevice.current().play(.success)
                dismiss()
            }
        }
    }
}
