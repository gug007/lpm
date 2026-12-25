import Foundation

/// Copies have no memory of their own: an original and all its copies share one. Says
/// who else loses a session deleted from a project's list, in the words of the
/// desktop's dialog (memorySharing.ts).
enum MemorySharing {
    /// Nil when nobody else has it.
    static func note(for project: String, in projects: [Project]) -> String? {
        guard let this = projects.first(where: { $0.name == project }) else { return nil }
        let label = { (name: String) in projects.first { $0.name == name }?.label ?? name }
        let original = this.isDuplicate ? this.parentName : this.name
        let others = projects.filter { $0.parentName == original && $0.name != project }.map(\.label)
        let named = this.isDuplicate ? [label(original)] + others : others
        guard let first = named.first else { return nil }
        guard named.count > 1 else { return "\(first) shares this memory, so it goes from there too." }
        let who = named.count == 2 ? named.joined(separator: " and ")
            : this.isDuplicate ? "\(first) and its \(others.count) other copies"
            : "\(this.label)'s \(others.count) copies"
        return "\(who) share this memory, so it goes from them too."
    }

    /// `text` with the note under it.
    static func message(_ text: String, deletingFrom project: String, in projects: [Project]) -> String {
        [text, note(for: project, in: projects)].compactMap { $0 }.joined(separator: "\n\n")
    }
}
