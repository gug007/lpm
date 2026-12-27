import Foundation

/// A failed Git operation as the alert shows it: which operation failed — the
/// desktop's "Pull failed" — over what Git or the Mac said about it.
struct GitOpError: Equatable {
    /// The way on for a commit that is in without its push: push again, or take in the
    /// commits origin has first, as pushing again would only be refused again.
    enum Repush: Equatable {
        case retry, pullFirst

        var label: String {
            switch self {
            case .retry: "Retry"
            case .pullFirst: "Pull and push"
            }
        }
    }

    /// What a pull left conflicts as: changes to work through, or a stopped pull, which
    /// can be undone too.
    enum Conflicts: Equatable {
        case landed, stopped
    }

    let title: String
    let message: String
    var repush: Repush? = nil
    var conflicts: Conflicts? = nil

    /// A pull that stopped on conflicts, without the way out the Mac spells out for
    /// phones that have no button for it (gitconflict.rs).
    static func pullStopped(_ error: String) -> GitOpError? {
        guard error.hasPrefix("The pull stopped on conflicts in "),
              let end = error.range(of: ". Resolve ") else { return nil }
        return GitOpError(title: "Pull failed", message: error[..<end.lowerBound] + ".", conflicts: .stopped)
    }

    /// The commit is in and its push failed: why on the first line, then the rest of
    /// what Git said.
    static func unpushed(_ error: String) -> GitOpError {
        let text = error.trimmingCharacters(in: .whitespacesAndNewlines)
        var lines = text.components(separatedBy: "\n")
        let at = lines.firstIndex {
            let line = $0.trimmingCharacters(in: .whitespaces)
            return !line.isEmpty && !line.lowercased().hasPrefix("warning:")
        }
        let first = at.map { lines.remove(at: $0) } ?? ""
        let rest = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        return GitOpError(title: "Committed, but not pushed",
                          message: [reason(first), rest].filter { !$0.isEmpty }.joined(separator: "\n\n"),
                          repush: text.contains(pullFirstHint) ? .pullFirst : .retry)
    }

    // The Mac ends the message for a push origin refused because it has commits we
    // don't with this phrase (gitpush.rs).
    private static let pullFirstHint = "Pull first, then push"

    /// Why a push failed, on one line of git's output: "Could not resolve hostname
    /// github.com" (the desktop's `pushErrorReason`).
    private static func reason(_ line: String) -> String {
        [(#"^(?i)(?:(?:ssh|remote|fatal|error):\s+)+"#, ""),
         (#"^unable to access '[^']*':\s+"#, ""),
         (#"^(Could not resolve hostname [^\s:]+):.*$"#, "$1")]
            .reduce(line.trimmingCharacters(in: .whitespaces)) { text, rule in
                text.replacingOccurrences(of: rule.0, with: rule.1, options: .regularExpression)
            }
    }
}
