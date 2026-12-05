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
    }

    static func plan(_ items: [ConversationItem], id: String) -> Plan? {
        guard let at = items.firstIndex(where: { $0.id == id }), let prompt = items[at].prompt,
              !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        let later = items[(at + 1)...]
        let line = firstLine(prompt)
        let skip = later.filter { $0.prompt.map(firstLine) == line }.count
        let paths = later.compactMap { item -> String? in
            guard let tool = item.tool, tool.what == "edit", tool.state == .done, !tool.path.isEmpty else { return nil }
            return tool.path
        }
        let ran = later.contains { $0.tool?.what == "run" }
        return Plan(item: id, prompt: prompt, skip: skip, changed: Set(paths).count, ran: ran)
    }

    private static func firstLine(_ text: String) -> String {
        (text.split(separator: "\n", omittingEmptySubsequences: false)
            .first { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
            .map(String.init) ?? "").trimmingCharacters(in: .whitespaces)
    }
}
