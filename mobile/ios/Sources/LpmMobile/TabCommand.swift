import SwiftUI

/// The command a plain shell's tab runs or last ran, as its entry in `terminals` gives it.
struct TabCommand: Hashable {
    enum End { case passed, failed, stopped }

    /// Empty for a tab named after it already.
    let line: String
    /// When it started, in Unix milliseconds, if the Mac saw it start.
    let since: Int?
    let code: Int?
    /// When it ended.
    let at: Int?

    init?(_ o: [String: Any]?) {
        guard let o else { return nil }
        line = o["line"] as? String ?? ""
        since = (o["since"] as? NSNumber)?.intValue
        code = (o["code"] as? NSNumber)?.intValue
        at = (o["at"] as? NSNumber)?.intValue
    }

    /// Nil while it runs. Ctrl-C is neither a pass nor a failure.
    var end: End? {
        code.map { $0 == 0 ? .passed : $0 == 130 ? .stopped : .failed }
    }

    /// For how long it has run, or how long ago it ended.
    var countsFrom: Int? { end == nil ? since : at }

    func reading(now: Int) -> String {
        let took = countsFrom.map { shortDuration(millis: now - $0) }
        return switch end {
        case nil: ["Running", took].compactMap { $0 }.joined(separator: " ")
        case .passed: ["Passed", took.map { "\($0) ago" }].compactMap { $0 }.joined(separator: " ")
        case .failed: ["Failed", took.map { "\($0) ago" }].compactMap { $0 }.joined(separator: " ")
        case .stopped: ["Stopped", took.map { "\($0) ago" }].compactMap { $0 }.joined(separator: " ")
        }
    }
}

/// The end of a shell's row: a dot while its command runs, a check or a cross once it
/// ended, and the time.
struct TabCommandTrail: View {
    let command: TabCommand

    var body: some View {
        HStack(spacing: 6) {
            switch command.end {
            case nil: Circle().fill(.cyan).frame(width: 7, height: 7)
            case .passed: Image(systemName: "checkmark").foregroundStyle(.green)
            case .failed: Image(systemName: "xmark").foregroundStyle(.red)
            case .stopped: EmptyView()
            }
            if let from = command.countsFrom {
                ElapsedText(since: from, until: nil).foregroundStyle(.secondary)
            }
        }
        .imageScale(.small)
        .lineLimit(1)
    }
}
