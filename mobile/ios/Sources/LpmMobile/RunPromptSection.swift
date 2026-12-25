import SwiftUI

/// Who gets the prompt of "Run in duplicates": the project itself, in the terminal it
/// was typed for, and the new copies when they run an agent to give it to. The files
/// attached to it go wherever it goes.
struct RunPromptWords {
    let name: String
    let copies: Int
    let copiesPrompted: Bool
    var files = 0

    var title: String {
        guard copiesPrompted else { return "Prompt for \(name)" }
        return copies == 1 ? "Prompt for both runs" : "Prompt for all \(copies + 1) runs"
    }

    func note(_ prompt: String) -> String {
        if prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Nothing is sent while this is blank." }
        return [who, attached].compactMap { $0 }.joined(separator: " ")
    }

    private var who: String {
        guard copiesPrompted else { return "Only \(name) gets this prompt, in its open terminal." }
        return "\(name) gets it in its open terminal, "
            + (copies == 1 ? "the copy once it's ready." : "the copies once they're ready.")
    }

    private var attached: String? {
        switch files {
        case 0: return nil
        case 1: return "The attached file goes with it."
        default: return "The \(files) attached files go with it."
        }
    }
}

/// The prompt "Run in duplicates" is about to send, first in the Duplicate sheet and
/// there whatever the copies run, as the project itself runs it.
struct RunPromptSection: View {
    let words: RunPromptWords
    @Binding var prompt: String

    var body: some View {
        Section {
            TextField("Prompt for an AI agent (optional)", text: $prompt, axis: .vertical)
                .lineLimit(1...4)
        } header: {
            Text(words.title)
        } footer: {
            Text(words.note(prompt))
        }
    }
}
