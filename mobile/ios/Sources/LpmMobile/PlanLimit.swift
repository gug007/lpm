import Foundation

/// Which of a plan's limits a failed request names, and when it resets. The desktop's
/// conversation/planLimit.ts.
enum PlanLimit {
    /// "resets 4am (Europe/Paris)", "resets Oct 9 at 5:30pm", and Codex's "try again at
    /// Dec 9th, 2026 6:52 PM".
    private static let reset = try! NSRegularExpression(
        pattern: #"\b(?:resets|try again at) (?:([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{4}))?,? (?:at )?)?(\d{1,2})(?::(\d{2}))? ?([ap])m\b(?: \(([\w/+-]+)\))?"#,
        options: .caseInsensitive)
    private static let epoch = try! NSRegularExpression(pattern: #"limit reached\|(\d{10})\b"#)
    private static let model = try! NSRegularExpression(pattern: #"\b(opus|sonnet|haiku|fable)\b"#, options: .caseInsensitive)
    private static let weekly = try! NSRegularExpression(pattern: #"\bweekly\b"#, options: .caseInsensitive)
    private static let session = try! NSRegularExpression(pattern: #"\b(?:session|5-hour)\b"#, options: .caseInsensitive)
    private static let months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

    /// What each group of the first match reads; nil without a match.
    private static func read(_ expression: NSRegularExpression, _ text: String) -> [String?]? {
        guard let match = expression.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (0..<match.numberOfRanges).map { Range(match.range(at: $0), in: text).map { String(text[$0]) } }
    }

    static func title(_ text: String) -> String {
        if let name = read(model, text)?[1] { return "\(name.capitalized) limit reached" }
        if read(weekly, text) != nil { return "Weekly limit reached" }
        return read(session, text) != nil ? "Session limit reached" : "Usage limit reached"
    }

    /// When the limit a line said at `saidAt` names resets; nil when it doesn't say. A
    /// clock it doesn't know is taken for the phone's.
    static func resets(_ text: String, saidAt: Date) -> Date? {
        if let seconds = read(epoch, text)?[1].flatMap(Double.init) { return Date(timeIntervalSince1970: seconds) }
        guard let m = read(reset, text), let hour = m[4].flatMap(Int.init), let half = m[6] else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = m[7].flatMap { TimeZone(identifier: $0) ?? TimeZone(abbreviation: $0) } ?? .current
        var at = calendar.dateComponents([.year, .month, .day], from: saidAt)
        at.hour = hour % 12 + (half.lowercased() == "p" ? 12 : 0)
        at.minute = m[5].flatMap(Int.init) ?? 0
        guard let name = m[1]?.lowercased() else {
            guard let today = calendar.date(from: at), today <= saidAt else { return calendar.date(from: at) }
            at.day = at.day.map { $0 + 1 }
            return calendar.date(from: at)
        }
        guard let month = months.firstIndex(of: name) else { return nil }
        at.month = month + 1
        at.day = m[2].flatMap(Int.init)
        if let year = m[3].flatMap(Int.init) {
            at.year = year
        } else if let next = calendar.date(from: at), next <= saidAt {
            at.year = at.year.map { $0 + 1 }
        }
        return calendar.date(from: at)
    }

    /// "Resets at 3:00 PM, in 1h 42m.", or once it has: "The limit reset at 3:00 PM."
    static func resetWords(_ at: Date, now: Date) -> String {
        let (reset, now) = (at.timeIntervalSince1970 * 1000, now.timeIntervalSince1970 * 1000)
        let when = LimitStop.whenWords(reset, now: now)
        return reset > now ? "Resets \(when), in \(durationShort(reset - now))."
            : "The limit reset \(when.replacingOccurrences(of: "Yesterday", with: "yesterday"))."
    }
}
