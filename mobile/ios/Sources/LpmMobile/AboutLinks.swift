import Foundation
import SwiftUI

/// A link in a project's About, named from its URL alone as the desktop names
/// it (src/aboutLinks.ts): a ticket's key, "Slack thread", a pull request's
/// number, or else the site.
struct AboutLink: Identifiable, Equatable {
    enum Kind: String { case jira, linear, slack, pr, issue, sentry, notion, figma, web }

    let url: String
    let kind: Kind
    /// What the link is in a word or two, for a chip or a row.
    let name: String
    /// The same as a phrase: "AND-1423 in Jira".
    let what: String
    /// The site, without "www.".
    let host: String
    /// The site its icon is kept for, host and port, or nil for one never asked.
    let site: String?

    var id: String { url }

    /// The letter shown until the site's icon arrives, or when it has none.
    var glyph: String {
        switch kind {
        case .jira: return "J"
        case .linear: return "L"
        case .slack: return "#"
        case .sentry: return "S"
        case .notion: return "N"
        case .figma: return "F"
        default:
            return host.first(where: { $0.isLetter || $0.isNumber }).map { String($0).uppercased() } ?? "↗"
        }
    }

    private static let tileColors: [Color] = [.blue, .purple, .green, .orange, .cyan, .red]

    var tileColor: Color {
        var h: UInt32 = 0
        for c in host.unicodeScalars { h = h &* 31 &+ c.value }
        return Self.tileColors[Int(h % UInt32(Self.tileColors.count))]
    }
}

enum AboutLinks {
    private static let urlPattern = try! NSRegularExpression(pattern: #"https?://[^\s<>"'`]+"#)
    /// A link written as [name](url) goes by that name.
    private static let namedPattern = try! NSRegularExpression(pattern: #"\[([^\]\n]+)\]\((https?://[^\s)]+)\)"#)
    private static let trailing = CharacterSet(charactersIn: ".,;:!?)]")

    static func host(of url: String) -> String {
        let host = URLComponents(string: url)?.host?.lowercased()
            ?? String(url.split(separator: "/", omittingEmptySubsequences: true).dropFirst().first ?? "")
        let port = URLComponents(string: url)?.port.map { ":\($0)" } ?? ""
        let bare = host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
        return bare + port
    }

    private static let linearKey = try! NSRegularExpression(pattern: #"linear\.app/[^/]+/issue/([A-Za-z][A-Za-z0-9]*-\d+)"#)
    private static let jiraKey = try! NSRegularExpression(pattern: #"/browse/([A-Za-z][A-Za-z0-9]*-\d+)(?:[/?#]|$)"#)
    private static let githubPull = try! NSRegularExpression(pattern: #"^https?://[^/]+/[^/]+/[^/]+/pull/(\d+)"#)
    private static let gitlabMerge = try! NSRegularExpression(pattern: #"/-/merge_requests/(\d+)"#)
    private static let githubIssue = try! NSRegularExpression(pattern: #"^https?://[^/]+/[^/]+/[^/]+/issues/(\d+)"#)
    private static let gitlabIssue = try! NSRegularExpression(pattern: #"/-/issues/(\d+)"#)

    private static func first(_ re: NSRegularExpression, in text: String) -> String? {
        guard let m = re.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
              m.numberOfRanges > 1, let r = Range(m.range(at: 1), in: text) else { return nil }
        return String(text[r])
    }

    private static func endsWith(_ host: String, _ domain: String) -> Bool {
        host == domain || host.hasSuffix("." + domain)
    }

    static func parse(_ raw: String) -> AboutLink {
        var url = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while let last = url.unicodeScalars.last, trailing.contains(last) { url.removeLast() }
        let host = host(of: url)
        let bareHost = host.split(separator: ":").first.map(String.init) ?? host
        let site = iconSite(url)
        func make(_ kind: AboutLink.Kind, _ name: String, _ what: String) -> AboutLink {
            AboutLink(url: url, kind: kind, name: name, what: what, host: host, site: site)
        }
        if let key = first(linearKey, in: url)?.uppercased() {
            return make(.linear, key, "\(key) in Linear")
        }
        if let key = first(jiraKey, in: url)?.uppercased() {
            return make(.jira, key, "\(key) in Jira")
        }
        if endsWith(bareHost, "slack.com"), url.contains("/archives/") {
            return make(.slack, "Slack thread", "the Slack thread")
        }
        if bareHost == "github.com", let n = first(githubPull, in: url) {
            return make(.pr, "#\(n)", "pull request #\(n)")
        }
        if let n = first(gitlabMerge, in: url) {
            return make(.pr, "!\(n)", "merge request !\(n)")
        }
        if bareHost == "github.com", let n = first(githubIssue, in: url) {
            return make(.issue, "#\(n)", "issue #\(n)")
        }
        if let n = first(gitlabIssue, in: url) {
            return make(.issue, "#\(n)", "issue #\(n)")
        }
        if endsWith(bareHost, "sentry.io") { return make(.sentry, "Sentry", "the Sentry issue") }
        if endsWith(bareHost, "notion.so") || endsWith(bareHost, "notion.site") {
            return make(.notion, "Notion", "the Notion page")
        }
        if endsWith(bareHost, "figma.com") { return make(.figma, "Figma", "the Figma file") }
        let named = host.isEmpty ? url : host
        return make(.web, named, named)
    }

    /// Each link once, in the order the text has them.
    static func links(in text: String) -> [AboutLink] {
        let range = NSRange(text.startIndex..., in: text)
        var names: [String: String] = [:]
        for m in namedPattern.matches(in: text, range: range) {
            guard let name = Range(m.range(at: 1), in: text), let url = Range(m.range(at: 2), in: text) else { continue }
            names[String(text[url])] = text[name].trimmingCharacters(in: .whitespaces)
        }
        var seen = Set<String>()
        var out: [AboutLink] = []
        for m in urlPattern.matches(in: text, range: range) {
            guard let r = Range(m.range, in: text) else { continue }
            var link = parse(String(text[r]))
            guard link.url.count > "https://".count, seen.insert(link.url).inserted else { continue }
            if let name = names[link.url] {
                link = AboutLink(url: link.url, kind: link.kind, name: name, what: name, host: link.host, site: link.site)
            }
            out.append(link)
        }
        return out
    }

    /// The About in Markdown, with each bare link tappable too.
    static func attributed(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace, failurePolicy: .returnPartiallyParsedIfPossible)
        var out = (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
        for link in links(in: text) {
            guard let url = URL(string: link.url) else { continue }
            var from = out.startIndex
            while let r = out[from...].range(of: link.url) {
                out[r].link = url
                from = r.upperBound
            }
        }
        return out
    }

    /// The site an icon is kept for: host and port.
    static func iconSite(_ url: String) -> String? {
        guard let c = URLComponents(string: url), let scheme = c.scheme?.lowercased(),
              scheme == "http" || scheme == "https", let host = c.host?.lowercased(), !host.isEmpty else { return nil }
        return c.port.map { "\(host):\($0)" } ?? host
    }

    /// How many of a row's links show as icons before the rest fold into "+N".
    static let shownOnRow = 3
}
