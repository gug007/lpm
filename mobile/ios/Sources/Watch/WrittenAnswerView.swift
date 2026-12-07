import SwiftUI
import WatchKit

/// Words for a button that takes them ("Reply", "Tell Claude…"), under what
/// they answer: dictated, scribbled or typed in the field, or a chip in a tap,
/// your own recent answers first.
struct WrittenAnswerView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.dismiss) private var dismiss
    let item: WatchItem
    let button: WatchButton
    let onSent: () -> Void

    @State private var text = ""
    @State private var sending = false
    @State private var problem: String?
    @State private var done: AnswerOutcome?

    var body: some View {
        Group {
            if let done {
                AnswerOutcomeView(outcome: done, to: item.from) {
                    dismiss()
                    onSent()
                }
            } else {
                form
            }
        }
        .navigationTitle(button.title)
    }

    private static let top = "top"

    private struct Chip {
        let words: String
        let recent: Bool
    }

    private var chips: [Chip] {
        let recent = button.suggestions.isEmpty ? [] : WatchRecents.answers(for: item.kind)
        return recent.map { Chip(words: $0, recent: true) }
            + button.suggestions.filter { !recent.contains($0) }.map { Chip(words: $0, recent: false) }
    }

    private var form: some View {
        ScrollViewReader { scroller in
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    if sending {
                        ProgressView()
                            .frame(maxWidth: .infinity)
                            .id(Self.top)
                    }
                    if let problem {
                        Text(problem)
                            .font(.footnote)
                            .foregroundStyle(.red)
                            .id(Self.top)
                    }
                    ItemLabel(item: item)
                    if !item.headline.isEmpty {
                        Text(item.headline)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .lineLimit(4)
                    }
                    TextField(button.placeholder.isEmpty ? "Answer…" : button.placeholder, text: $text)
                        .onSubmit { send(text) }
                    ChipFlow {
                        ForEach(chips, id: \.words) { chip in
                            Button {
                                send(chip.words)
                            } label: {
                                HStack(spacing: 4) {
                                    if chip.recent {
                                        Image(systemName: "clock")
                                            .accessibilityLabel("Recent")
                                    }
                                    Text(chip.words)
                                }
                                .font(.footnote)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(Capsule().fill(Color.white.opacity(0.14)))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .onChange(of: sending || problem != nil) { _, shown in
                if shown { withAnimation { scroller.scrollTo(Self.top) } }
            }
        }
        .disabled(sending)
    }

    private func send(_ words: String) {
        let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty, !sending else { return }
        sending = true
        problem = nil
        Task {
            let outcome = await phone.answer(item, button, text: words)
            sending = false
            switch outcome {
            case .sent:
                WatchRecents.noteAnswer(words, for: item.kind)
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
