import Foundation

/// How long the Mac takes to answer the link's heartbeat ping, in milliseconds:
/// the middle of the last three, so one stray ping doesn't flip the line.
struct LinkLatency: Equatable {
    /// At or past this, typing in the terminal lags enough to feel.
    static let slowAt = 300
    private static let kept = 3

    private(set) var samples: [Int] = []

    mutating func add(_ ms: Int) {
        samples.append(max(0, ms))
        if samples.count > Self.kept { samples.removeFirst(samples.count - Self.kept) }
    }

    var ms: Int? {
        guard !samples.isEmpty else { return nil }
        return samples.sorted()[(samples.count - 1) / 2]
    }

    /// Never on the first answer alone, which can carry a waking radio's delay.
    var isSlow: Bool { samples.count >= 2 && (ms ?? 0) >= Self.slowAt }
}
