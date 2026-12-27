import SwiftUI

/// What the line across the top of the chat says: the prompt of the turn being read, and
/// the prompts the steps lead to. The desktop's src/conversation/pinnedPrompt.ts.
struct ConversationPromptLine: Equatable {
    struct Prompt: Equatable {
        let row: String
        let text: String
        let at: Date?
    }

    let prompt: Prompt
    /// Where Previous and Next lead; nil when there's nowhere to go.
    var before: String?
    var after: String?
    /// There are prompts to step between.
    var several = false

    private static func prompts(_ rows: [ConversationRow]) -> [(index: Int, prompt: Prompt)] {
        rows.enumerated().compactMap { index, row in
            guard case .item(let item) = row, case .prompt(let text, _) = item.kind else { return nil }
            return (index, Prompt(row: row.id, text: text, at: item.at))
        }
    }

    /// Every prompt in the chat, in its order.
    static func all(_ rows: [ConversationRow]) -> [Prompt] { prompts(rows).map(\.prompt) }

    /// The prompts holding every word of `query`, in their order.
    static func having(_ query: String, in prompts: [Prompt]) -> [Prompt] {
        let words = MemorySearch.words(query)
        guard !words.isEmpty else { return prompts }
        return prompts.filter { prompt in
            let text = prompt.text.lowercased()
            return words.allSatisfy { text.contains($0) }
        }
    }

    /// For the turn the row `top` at the top of the screen is in. It stays while that
    /// turn's prompt shows, so stepping from one to the next never takes the buttons from
    /// under the finger. Only at the chat's start, with the first prompt still the top
    /// row, is there none, unless `always`. Previous goes to the turn's own prompt first,
    /// then to the one before; `passed` when that prompt is the top row and starts above it.
    /// Next at the chat's start leads past a first prompt with only its day over it.
    static func of(_ rows: [ConversationRow], top: String?, always: Bool = false,
                   passed: Bool = false) -> ConversationPromptLine? {
        let prompts = prompts(rows)
        guard let first = prompts.first else { return nil }
        guard let at = top.flatMap({ top in rows.firstIndex { $0.id == top } }),
              let found = prompts.lastIndex(where: { $0.index <= at }) else {
            guard always else { return nil }
            let starts = rows[..<first.index].allSatisfy { if case .day = $0 { true } else { false } }
            return ConversationPromptLine(prompt: first.prompt,
                                          after: starts ? prompts.dropFirst().first?.prompt.row : first.prompt.row,
                                          several: prompts.count > 1)
        }
        let shows = prompts[found].index == at
        guard always || found > 0 || !shows else { return nil }
        let before = shows && !passed ? found - 1 : found
        return ConversationPromptLine(prompt: prompts[found].prompt,
                                      before: before >= 0 ? prompts[before].prompt.row : nil,
                                      after: found + 1 < prompts.count ? prompts[found + 1].prompt.row : nil,
                                      several: prompts.count > 1)
    }
}
