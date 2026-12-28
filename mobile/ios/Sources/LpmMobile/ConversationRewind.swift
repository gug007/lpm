import Foundation

/// What rewinding to before a prompt goes back over: the desktop's
/// conversation/rewind.ts.
enum ConversationRewind {
    struct Plan: Equatable {
        /// The prompt's entry, which the conversation stops short of once rewound.
        let item: String
        let prompt: String
        /// Later prompts that read the same, to pass on the way up Claude's list.
        let skip: Int
        /// Files the agent changed since.
        let changed: Int
        /// It ran commands since: what they changed, a rewind leaves.
        var ran = false
        /// The files the agent edited since.
        var paths: [String] = []
        /// lpm's copy of the files from before the prompt's turn, kept only when it holds
        /// every one of `paths`: lpm puts them back, Claude only the conversation.
        var checkpoint: String?
        /// What lpm puts back for it.
        var files: Files?
        /// The pictures the prompt holds.
        var images = 0

        /// Files going back to before the prompt puts back.
        var count: Int { files?.count ?? changed }
    }

    struct Files: Equatable {
        let count: Int
        /// Every file goes back, what was changed outside the chat included, as the
        /// chat's changes won't come off alone.
        let whole: Bool
        /// Another tab's agent has worked in the folder since.
        let others: Bool
    }

    static func plan(_ items: [ConversationItem], id: String) -> Plan? {
        guard let at = items.firstIndex(where: { $0.id == id }), let prompt = items[at].prompt,
              !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        let later = items[(at + 1)...]
        let line = firstLine(prompt)
        let skip = later.filter { $0.prompt.map(firstLine) == line }.count
        let edited = editedPaths(later)
        let ran = later.contains { $0.tool?.what == "run" }
        var images = 0
        if case .prompt(_, let count) = items[at].kind { images = count }
        return Plan(item: id, prompt: prompt, skip: skip, changed: edited.count, ran: ran, paths: edited,
                    checkpoint: items[at].checkpoint, images: images)
    }

    /// The files finished edits among `items` changed, each once: those of `changes`, where
    /// they were added up already.
    static func editedPaths(_ items: ArraySlice<ConversationItem>, _ changes: ConversationChanges? = nil) -> [String] {
        if let changes { return changes.files.map(\.path) }
        var seen = Set<String>()
        return items.compactMap(editedPath).filter { seen.insert($0).inserted }
    }

    /// A prompt Claude's /rewind can go back to before, and the files changed since.
    struct Choice: Equatable, Identifiable {
        let item: ConversationItem
        let changed: Int
        var id: String { item.id }
    }

    /// The prompts Claude's /rewind lists, newest first.
    static func choices(_ items: [ConversationItem]) -> [Choice] {
        var changed = Set<String>()
        var choices: [Choice] = []
        for item in items.reversed() {
            if let path = editedPath(item) { changed.insert(path) }
            if let prompt = item.prompt, rewindsTo(prompt) { choices.append(Choice(item: item, changed: changed.count)) }
        }
        return choices
    }

    /// Claude lists what was typed to it, shell lines included, but not its own commands.
    static func rewindsTo(_ text: String) -> Bool {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return !text.isEmpty && PromptPieces.leadingCommand(text) == nil
    }

    /// The file a finished edit changed.
    private static func editedPath(_ item: ConversationItem) -> String? {
        guard let tool = item.tool, tool.what == "edit", tool.state == .done, !tool.path.isEmpty else { return nil }
        return tool.path
    }

    static func firstLine(_ text: String) -> String {
        (text.split(separator: "\n", omittingEmptySubsequences: false)
            .first { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
            .map(String.init) ?? "").trimmingCharacters(in: .whitespaces)
    }
}
