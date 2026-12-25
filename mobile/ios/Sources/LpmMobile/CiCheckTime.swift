import Foundation

/// How a check stands in time, as the desktop's checks menu says it: "1m 20s,
/// usually 2m" while it runs, "Passed in 22s" after.
struct CiCheckTime: Equatable {
    var startedAt: Date?
    var completedAt: Date?
    /// How many seconds it usually takes; nil until the Mac knows.
    var usual: Int?

    /// A check past its usual time is still running, so its bar never quite fills.
    private static let fullest = 0.95

    init(startedAt: Date? = nil, completedAt: Date? = nil, usual: Int? = nil) {
        self.startedAt = startedAt
        self.completedAt = completedAt
        self.usual = usual
    }

    init(_ o: [String: Any]) {
        startedAt = Self.date(o["startedAt"])
        completedAt = Self.date(o["completedAt"])
        usual = o["usualSeconds"] as? Int
    }

    func text(_ state: CiCheck.State, now: Date) -> String {
        switch state {
        case .skipped: return "Skipped"
        case .pending:
            guard let startedAt else { return "Waiting" }
            let elapsed = formatDuration(Self.seconds(from: startedAt, to: now))
            return usual.map { "\(elapsed), usually \(Self.rough($0))" } ?? elapsed
        case .pass, .fail:
            guard let startedAt, let completedAt else { return "" }
            let took = formatDuration(Self.seconds(from: startedAt, to: completedAt))
            return state == .pass ? "Passed in \(took)" : "Failed after \(took)"
        }
    }

    /// How far along a running check is against its usual time; nil with none to go by.
    func progress(_ state: CiCheck.State, now: Date) -> Double? {
        guard state == .pending, let startedAt, let usual, usual > 0 else { return nil }
        return min(Self.fullest, Double(Self.seconds(from: startedAt, to: now)) / Double(usual))
    }

    /// "25s", "2m": near enough for how long something usually takes.
    static func rough(_ seconds: Int) -> String {
        if seconds < 60 {
            return "\(min(55, max(5, Int((Double(seconds) / 5).rounded()) * 5)))s"
        }
        return formatDuration(Int((Double(seconds) / 60).rounded()) * 60)
    }

    private static func seconds(from start: Date, to end: Date) -> Int {
        max(0, Int(end.timeIntervalSince(start)))
    }

    /// GitLab writes fractions of a second, GitHub doesn't.
    private static func date(_ value: Any?) -> Date? {
        guard let text = value as? String else { return nil }
        return (try? Date(text, strategy: .iso8601))
            ?? (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
    }
}
