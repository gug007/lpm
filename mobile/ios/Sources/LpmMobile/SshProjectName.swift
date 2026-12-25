import Foundation

/// The name a new SSH project is offered: the folder it opens, or the account it
/// signs in with when there is no folder to name it after. The desktop's
/// sshProjectName.ts picks the same.
struct SshProjectName: Equatable {
    let name: String
    /// Said under the name while it is still lpm's.
    let hint: String?

    init(dir: String, user: String, host: String, taken: Set<String>) {
        let folder = Self.folderSlug(dir)
        let account = [user, host].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }.joined(separator: "-")
        let idea = folder.isEmpty ? ProjectNames.slugify(account) : folder
        name = Self.free(idea, taken: taken)
        if name != idea {
            hint = "“\(idea)” is taken, so this is the next free name."
        } else {
            hint = folder.isEmpty ? nil : "Taken from the folder. Change it if you like."
        }
    }

    private static func folderSlug(_ dir: String) -> String {
        let last = dir.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: "/").last ?? ""
        return last == "~" ? "" : ProjectNames.slugify(String(last.drop { $0 == "." }))
    }

    private static func free(_ idea: String, taken: Set<String>) -> String {
        guard !idea.isEmpty, taken.contains(idea) else { return idea }
        return (2...).lazy.map { "\(idea)-\($0)" }.first { !taken.contains($0) } ?? idea
    }
}
