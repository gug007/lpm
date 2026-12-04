import Foundation

/// The files a conversation's steps touched, by every name an answer may give them:
/// "page.tsx", "app/checkout/page.tsx" or the whole path. A name two files share
/// opens neither. Any other path in a folder opens too, as it would from the terminal.
struct ConversationFileLinks: Equatable {
    private let paths: [String: String]

    private static let scheme = "lpm-file"
    /// A line, and a column, after a name: `:12:3` or `#L12C3`.
    private static let position = #/(:\d+(:\d+)?|#L\d+(C\d+)?(-L?\d+)?)$/#
    /// A file in a folder by the terminal's rules (pathtap.js): `/abs/a.ts`, `~/a.md`,
    /// `./a.ts` or `src/a.ts`, ending in an extension.
    private static let pathShape = #/(~\/|\.{1,2}\/|\/|[\w.\-][\w.@+\-]*\/)[\w.@+\-\/]*\.[A-Za-z]\w{0,9}/#

    init(_ items: [ConversationItem]) {
        self.init(files: Self.files(items))
    }

    init(files: Set<String>) {
        var paths: [String: String] = [:]
        var shared: Set<String> = []
        for path in files {
            let parts = path.split(separator: "/")
            var names = parts.indices.map { parts[$0...].joined(separator: "/") }
            names.append(path)
            for name in names {
                if let other = paths[name], other != path { shared.insert(name) } else { paths[name] = path }
            }
        }
        for name in shared { paths[name] = nil }
        self.paths = paths
    }

    /// The files the steps touched.
    static func files(_ items: [ConversationItem]) -> Set<String> {
        Set(items.compactMap { $0.tool?.path }.filter { !$0.isEmpty })
    }

    /// The link for a name in an answer, when it's one of the files or a path.
    func url(_ name: String) -> URL? {
        var written = name.trimmingCharacters(in: .whitespaces)
        if written.hasPrefix("file://") { written.removeFirst("file://".count) }
        if let at = written.firstMatch(of: Self.position)?.range { written.removeSubrange(at) }
        let key = written.hasPrefix("./") ? String(written.dropFirst(2)) : written
        guard let path = paths[key] ?? (written.wholeMatch(of: Self.pathShape) != nil ? written : nil) else {
            return nil
        }
        var parts = URLComponents()
        parts.scheme = Self.scheme
        parts.path = path
        return parts.url
    }

    /// Where paths are written in `text`.
    static func written(in text: Substring) -> [Range<Substring.Index>] {
        text.matches(of: pathShape).map(\.range)
    }

    /// The file a link opens: one made here, or a Markdown link to a file rather
    /// than a page, like `[a.ts](/Users/me/app/a.ts:12)`.
    func path(of url: URL) -> String? {
        if url.scheme == Self.scheme { return url.path }
        guard url.scheme == nil || url.isFileURL, let made = self.url(url.path) else { return nil }
        return made.path
    }
}
