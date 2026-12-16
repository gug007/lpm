import Foundation

/// Unchanged lines a diff leaves out.
struct DiffGap: Equatable {
    enum Place { case above, between, below }

    let place: Place
    /// Nil below the last hunk, where the diff alone doesn't say how many follow.
    let count: Int?
    /// The first of them, numbered as in the old file.
    let start: Int

    private static let step = 20

    /// How many one tap shows: all of a short gap, else the ones nearest the changes.
    var next: Int? {
        count.map { $0 <= 2 * Self.step ? $0 : place == .between ? 2 * Self.step : Self.step }
    }

    /// The lines one tap shows, in the old file's numbers; none while `count` isn't known.
    var opening: [ClosedRange<Int>] {
        guard let count, count > 0, let next else { return [] }
        let first = start...(start + Self.step - 1)
        let last = (start + count - Self.step)...(start + count - 1)
        if next == count { return [start...(start + count - 1)] }
        switch place {
        case .above: return [last]
        case .between: return [first, last]
        case .below: return [first]
        }
    }

    func title(opens: Bool) -> String {
        guard let count, let next else { return place == .below && opens ? "Show lines below" : "⋯" }
        let hidden = place == .between ? "hidden " : ""
        let side = place == .above ? " above" : place == .below ? " below" : ""
        let lines = "\(hidden)\(count == 1 ? "line" : "lines")\(side)"
        guard opens else { return "\(count) \(lines)" }
        return next == count ? "Show \(count) \(lines)" : "Show \(next) of \(count) \(lines)"
    }
}
