import Foundation

/// The files a conversation's steps touched, by every name an answer may give them:
/// "page.tsx", "app/checkout/page.tsx" or the whole path. A name two files share
/// opens neither.
struct ConversationFileLinks: Equatable {
    private let paths: [String: String]

    private static let scheme = "lpm-file"
    /// A line, and a column, after a name.
    private static let position = #/:\d+(:\d+)?$/#

    init(_ items: [ConversationItem]) {
        var paths: [String: String] = [:]
        var shared: Set<String> = []
        let files = Set(items.compactMap { $0.tool?.path }.filter { !$0.isEmpty })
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

    /// The link for a name in an answer, when it's one of the files.
    func url(_ name: String) -> URL? {
        var key = name.trimmingCharacters(in: .whitespaces)
        if key.hasPrefix("./") { key.removeFirst(2) }
        if let at = key.firstMatch(of: Self.position)?.range { key.removeSubrange(at) }
        guard let path = paths[key] else { return nil }
        var parts = URLComponents()
        parts.scheme = Self.scheme
        parts.path = path
        return parts.url
    }

    /// The file a link opens, for links made here.
    static func path(of url: URL) -> String? {
        url.scheme == scheme ? url.path : nil
    }
}
