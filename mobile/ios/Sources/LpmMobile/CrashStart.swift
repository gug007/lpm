import SwiftUI

/// Where a crashed service's log is read from: the first line of its last error, or
/// its last few lines when it printed none.
struct CrashStart: Equatable {
    static let lastLines = 6

    let line: Int
    /// The log over that line.
    let before: String

    init(log: String) {
        let lines = LogSeverity.lines(log)
        let end = (lines.lastIndex { !$0.allSatisfy(\.isWhitespace) } ?? 0) + 1
        line = LogSeverity.errorBlocks(lines).last?.first ?? max(0, end - Self.lastLines)
        before = lines[..<line].joined(separator: "\n")
    }
}

/// Marks that line behind the log for the list to scroll to: what's over it, laid out
/// as the log is, puts the mark where it starts.
struct CrashStartMark: View {
    private static let room: CGFloat = 8

    let crash: CrashStart
    let id: String

    var body: some View {
        VStack(spacing: 0) {
            if crash.line > 0 {
                Text(crash.before)
                    .font(.system(.caption, design: .monospaced))
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .hidden()
            }
            Color.clear.frame(height: 1).id(id)
                .padding(.top, -Self.room)
        }
    }
}
