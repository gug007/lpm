import Foundation

/// The file a code block shows lines of, as its fence names it, and where in it.
struct CodeFile: Equatable {
    let raw: String
    let line: Int
    let col: Int

    /// "src/auth.ts:40", or the name alone with no line.
    var label: String { line > 0 ? "\(raw):\(line)" : raw }
}

/// A fence's language and the file it names, as agents write one: on the language
/// (`ts:src/auth.ts:40`), in its place (`src/auth.ts`), or after it
/// (`ts title="src/auth.ts"`, `ts src/auth.ts`). The desktop's codeBlockInfo.ts.
enum MarkdownCodeInfo {
    /// The longest a line can be and still fit a code block on a phone.
    private static let wrapFrom = 40

    /// Code with a line that may run past the block's edge offers Wrap, here and on
    /// the desktop alike (its codeWrap.ts). Counted as the desktop counts, in UTF-16.
    static func offersWrap(_ code: String) -> Bool {
        code.split(separator: "\n", omittingEmptySubsequences: false).contains { $0.utf16.count > wrapFrom }
    }

    /// The same for a diff, by what its lines say without their signs.
    static func diffOffersWrap(_ diff: String) -> Bool {
        diff.split(separator: "\n", omittingEmptySubsequences: false).contains { line in
            guard !line.hasPrefix("@@") else { return false }
            let signed = line.first.map { "-+ ".contains($0) } ?? false
            return line.utf16.count - (signed ? 1 : 0) > wrapFrom
        }
    }

    static func of(_ opening: String) -> (language: String, file: CodeFile?) {
        let info = opening.drop { $0 == "`" || $0 == "~" }.trimmingCharacters(in: .whitespaces)
        let named = info.split(separator: " ", maxSplits: 1).first.map(String.init) ?? ""
        let meta = info.dropFirst(named.count).trimmingCharacters(in: .whitespaces)
        if let cut = named.firstIndex(of: ":"), cut > named.startIndex,
           let file = file(String(named[named.index(after: cut)...])) {
            return (String(named[..<cut]), file)
        }
        if named.contains(where: { $0 == "." || $0 == "/" }), let file = file(named) {
            return ((file.raw as NSString).pathExtension, file)
        }
        guard !meta.isEmpty else { return (named, nil) }
        let titled = meta.firstMatch(of: #/(?:title|file|filename)=["']?(?<name>[^"'\s]+)/#).map { String($0.name) }
        let said = titled ?? meta.split(separator: " ").first.map(String.init) ?? ""
        return (named, file(said))
    }

    private static func file(_ text: String) -> CodeFile? {
        guard let match = text.trimmingCharacters(in: .whitespaces)
            .wholeMatch(of: #/(?<raw>.*?)(?::(?<line>\d+)(?::(?<col>\d+))?|#L(?<anchor>\d+))?/#) else { return nil }
        let raw = String(match.raw)
        guard raw.wholeMatch(of: #/[^\s:]*[\w-]\.[A-Za-z]\w{0,9}/#) != nil else { return nil }
        let line = Int(match.line ?? match.anchor ?? "") ?? 0
        return CodeFile(raw: raw, line: line, col: Int(match.col ?? "") ?? 0)
    }

    /// A file in a folder by the terminal's rules (pathtap.js): `/abs/a.ts`, `~/a.md`,
    /// `./a.ts` or `src/a.ts`, ending in an extension.
    static let pathShape = #/(~\/|\.{1,2}\/|\/|[\w.\-][\w.@+\-]*\/)[\w.@+\-\/]*\.[A-Za-z]\w{0,9}/#
    private static let address = #/https?:\/\/\S+/#

    /// Where a block's code writes paths, outside its web addresses.
    static func paths(in code: Substring) -> [Range<Substring.Index>] {
        let addresses = code.matches(of: address).map(\.range)
        return code.matches(of: pathShape).map(\.range).filter { path in !addresses.contains { $0.overlaps(path) } }
    }
}
