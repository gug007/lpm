import Foundation

/// What to clone, from what people have at hand: an address with or without
/// https://, owner/repo on GitHub, or the whole `git clone …` line a README gives.
/// Text that is none of them comes back as it was, trimmed. Mirrors the desktop's
/// `typedClone`.
struct CloneInput: Equatable {
    static let notARepository = "This isn't a repository. Enter a URL, owner/repo or a git clone command."

    let url: String
    /// From a command's -b / --branch, or "".
    let branch: String

    init(_ text: String) {
        let raw = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let command = raw.range(of: #"^(?:\$\s+)?git\s+clone\s+"#, options: Self.matching) else {
            url = Self.onGitHub(Self.withScheme(Self.unquoted(raw)))
            branch = ""
            return
        }
        let line = raw[command.upperBound...]
            .split(omittingEmptySubsequences: false) { $0.isNewline || ";&|".contains($0) }.first ?? ""
        let words = line.split(whereSeparator: \.isWhitespace).map { Self.unquoted(String($0)) }
        guard let address = words.first(where: { Self.isRemote($0) || Self.isPlainAddress($0) }) else {
            url = raw
            branch = ""
            return
        }
        url = Self.withScheme(address)
        branch = Self.branch(of: words)
    }

    /// Whether the Mac can clone it, by its own rule (projects_crud validate_clone_url).
    var isRepository: Bool {
        url.range(of: #"[`$;&|<>()\\"'\s]"#, options: .regularExpression) == nil
            && url.range(of: #"^(?:(?:https?|ssh|git)://[^\s/]|[^\s@]*@[^\s:]+:\S)"#, options: .regularExpression) != nil
    }

    private static let matching: String.CompareOptions = [.regularExpression, .caseInsensitive]

    private static func isRemote(_ word: String) -> Bool {
        word.range(of: #"^(?:[a-z][a-z0-9+.-]*://|[^\s@/]+@[^\s:/]+:)"#, options: matching) != nil
    }

    /// github.com/acme/storefront: a host with a dot, then a path.
    private static func isPlainAddress(_ word: String) -> Bool {
        word.range(of: #"^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?/[^\s/]"#, options: matching) != nil
    }

    private static func withScheme(_ address: String) -> String {
        isPlainAddress(address) ? "https://\(address)" : address
    }

    private static func onGitHub(_ address: String) -> String {
        let ownerRepo = #"^[a-z0-9][a-z0-9-]{0,38}/(?!\.{1,2}$)[\w.-]+$"#
        return address.range(of: ownerRepo, options: matching) == nil ? address : "https://github.com/\(address)"
    }

    private static func unquoted(_ word: String) -> String {
        guard word.count > 1, let quote = word.first, "\"'".contains(quote), word.last == quote else { return word }
        return String(word.dropFirst().dropLast())
    }

    private static func branch(of words: [String]) -> String {
        for (i, word) in words.enumerated() {
            if word == "-b" || word == "--branch" { return i + 1 < words.count ? words[i + 1] : "" }
            if word.hasPrefix("--branch="), word.count > 9 { return String(word.dropFirst(9)) }
        }
        return ""
    }
}
