import Foundation

/// The lines about a question, for a place with room for only a few: `about` may be cut
/// short there, `kept` never is. It says how many lines the Mac left out ("… 3 more
/// lines") and what Allow picks when that isn't a plain "Yes".
struct AgentAskDetails: Equatable {
    let about: [String]
    let kept: [String]

    init(_ lines: [String]) {
        let at = lines.firstIndex(where: Self.isKept) ?? lines.count
        about = Array(lines[..<at])
        kept = Array(lines[at...])
    }

    /// The Mac's own line for `count` lines left out; nil for none.
    static func leftOut(_ count: Int) -> String? {
        count > 0 ? "… \(count) more \(count == 1 ? "line" : "lines")" : nil
    }

    private static func isKept(_ line: String) -> Bool { saysMore(line) || line.hasPrefix("Allow picks “") }

    static func saysMore(_ line: String) -> Bool {
        line.range(of: #"^… \d+ more lines?$"#, options: .regularExpression) != nil
    }
}
