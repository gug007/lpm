import Foundation

/// A copy whose pull request has merged with every commit it holds. `clean`: no
/// uncommitted or untracked files and no stash, so removing it loses nothing.
struct MergedCopy: Equatable {
    let project: String
    let number: Int
    let clean: Bool
    let isGitLab: Bool

    /// "Pull request #41", to start a sentence.
    var named: String { isGitLab ? "Merge request !\(number)" : "Pull request #\(number)" }

    init?(_ o: [String: Any]) {
        guard let project = o["project"] as? String, !project.isEmpty else { return nil }
        self.project = project
        number = o["number"] as? Int ?? 0
        clean = o["clean"] as? Bool ?? false
        isGitLab = o["host"] as? String == "gitlab"
    }
}

/// The offer to remove copies that have merged, in the words and by the rules of
/// the desktop sidebar's (mergedCopies.ts).
enum MergedOffer {
    /// The copies to offer: clean, not put off for that pull request, and with no
    /// agent at work or waiting on an answer in them.
    static func offered(_ projects: [Project], merged: [MergedCopy], dismissed: [String: Int]) -> [Project] {
        projects.filter { p in
            guard p.isDuplicate, let copy = merged.first(where: { $0.project == p.name }), copy.clean else {
                return false
            }
            return dismissed[p.name] != copy.number && p.busyAgents() == 0
        }
    }

    /// "2 copies of storefront are merged.", naming no original when they have several.
    static func text(_ copies: [Project], in projects: [Project]) -> String {
        let originals = Set(copies.map(\.parentName))
        let original = originals.count == 1 ? projects.first { originals.contains($0.name) }?.label : nil
        return "\(count(copies.count))\(original.map { " of \($0)" } ?? "") \(copies.count == 1 ? "is" : "are") merged."
    }

    static func removeLabel(_ total: Int) -> String { "Remove \(count(total))" }

    private static func count(_ n: Int) -> String { "\(n) \(n == 1 ? "copy" : "copies")" }
}
