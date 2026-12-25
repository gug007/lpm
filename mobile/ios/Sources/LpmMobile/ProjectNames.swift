import Foundation

/// The names the add-project form suggests.
enum ProjectNames {
    /// Lower-cases and collapses non-alphanumeric runs to single hyphens, trimming
    /// them from both ends — mirrors the desktop `slugify` so the Mac's name
    /// validation accepts what this produces.
    static func slugify(_ s: String) -> String {
        let lowered = s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        var mapped = ""
        var inGap = false
        for ch in lowered {
            let allowed = (ch.isASCII && (ch.isLetter || ch.isNumber)) || ch == "_" || ch == "." || ch == "-"
            if allowed {
                mapped.append(ch)
                inGap = false
            } else if !inGap {
                mapped.append("-")
                inGap = true
            }
        }
        return mapped.split(separator: "-", omittingEmptySubsequences: true).joined(separator: "-")
    }

    /// The Mac's answer to a name it can't use, in the desktop's words; any other
    /// answer as it came.
    static func problem(_ error: String, name: String) -> String {
        if error.hasPrefix("project "), error.hasSuffix(" already exists") {
            return "A project named “\(name)” already exists. Choose another name."
        }
        if error.hasPrefix("invalid project name") {
            return "“\(name)” can't be a project's name. Choose another one."
        }
        return error
    }

    static func lastPathComponent(_ path: String) -> String {
        let trimmed = path.hasSuffix("/") ? String(path.dropLast()) : path
        return trimmed.split(separator: "/").last.map(String.init) ?? trimmed
    }

    /// The repo name from a git URL: drop a trailing slash and `.git`, then take the
    /// last path segment (handling both URL and scp-like `git@host:group/repo` forms).
    static func repoName(from url: String) -> String {
        var s = url.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasSuffix("/") { s.removeLast() }
        if s.hasSuffix(".git") { s.removeLast(4) }
        if let slash = s.lastIndex(of: "/") {
            s = String(s[s.index(after: slash)...])
        } else if let colon = s.lastIndex(of: ":") {
            s = String(s[s.index(after: colon)...])
        }
        return s
    }
}
