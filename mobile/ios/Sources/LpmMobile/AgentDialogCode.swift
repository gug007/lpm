import Foundation

/// The code a dialog shows, as Claude draws an edit or a new file: under its title
/// ("Edit file") and path, each line with its number, a changed one marked − or +. A
/// removed line has its number from before, the others from after. The desktop's
/// agentDialogCode.ts.
struct AgentDialogCode {
    let path: String
    let rows: [ConversationDiffRow]
    /// A new file's lines, shown whole rather than as a change.
    let whole: Bool
    /// What the dialog says under them.
    let after: [String]
    /// The words that changed within a line, by its row.
    let words: [Int: Range<Int>]
    /// A line may run past the box's edge.
    let offersWrap: Bool

    enum FileAsk { case edit, create, overwrite }

    /// Claude's own titles over a file it wants to change, and its question under one
    /// whose title scrolled out of the rows read.
    private static let title = /(Edit|Create|Overwrite) file/.ignoresCase()
    private static let asks = /Do you want to (make this edit to|create|overwrite) (?:(.+)\?$)?/.ignoresCase()
    /// An edit's line: its number, then − or + when it changed. A new file's has no mark.
    private static let marked = /(\d+) ([-−+ ])(.*)/
    private static let plain = /(\d+)(?: (.*))?/
    private static let numbered = /\d+(?: |$)/

    /// What Claude's question asks to do to a file; nil when it's about none.
    static func fileAsked(_ question: String) -> FileAsk? {
        guard let verb = question.prefixMatch(of: asks)?.1.lowercased() else { return nil }
        return verb == "create" ? .create : verb == "overwrite" ? .overwrite : .edit
    }

    init?(_ lines: [String], question: String) {
        let top = lines.firstIndex { $0.wholeMatch(of: Self.title) != nil }
        let isNumbered = lines.map { $0.prefixMatch(of: Self.numbered) != nil }
        guard let first = lines.indices.first(where: { $0 > (top ?? -1) && isNumbered[$0] }) else { return nil }
        let asked = question.prefixMatch(of: Self.asks)
        let titled = top.flatMap { lines[$0].wholeMatch(of: Self.title) }.map { String($0.1) }
        let named = top.map { lines[($0 + 1)..<first].joined() } ?? ""
        guard let kind = titled ?? asked.map({ String($0.1) }),
              let path = named.isEmpty ? asked.flatMap({ $0.2.map(String.init) }) : named else { return nil }
        let whole = kind.lowercased() == "create"
        var rows: [ConversationDiffRow] = []
        var last = first
        var next: Int?
        for i in first..<lines.count where isNumbered[i] {
            // The lines between two numbered ones are a long line's rest, wrapped.
            for rest in lines[min(last + 1, i)..<i] {
                if case .code(let change, _, _, _)? = rows.last {
                    rows.append(.code(change, text: rest, old: nil, new: nil))
                }
            }
            guard let (change, text, number) = whole ? Self.plainRow(lines[i]) : Self.markedRow(lines[i]) else { return nil }
            if change == .del {
                rows.append(.code(.del, text: text, old: number, new: nil))
            } else {
                if let next, number > next { rows.append(.hunk(line: number, section: "")) }
                next = number + 1
                rows.append(.code(change, text: text, old: nil, new: number))
            }
            last = i
        }
        self.path = path
        self.rows = rows
        self.whole = whole
        after = Array(lines[(last + 1)...])
        words = whole ? [:] : ConversationDiffFold.wordChanges(rows)
        offersWrap = rows.contains { if case .code(_, let text, _, _) = $0 { MarkdownCodeInfo.offersWrap(text) } else { false } }
    }

    private static func markedRow(_ line: String) -> (ConversationDiffRow.Change, String, Int)? {
        if let number = Int(line) { return (.ctx, "", number) }
        guard let match = line.wholeMatch(of: marked), let number = Int(match.1) else { return nil }
        let change: ConversationDiffRow.Change = match.2 == "+" ? .add : match.2 == " " ? .ctx : .del
        return (change, String(match.3), number)
    }

    private static func plainRow(_ line: String) -> (ConversationDiffRow.Change, String, Int)? {
        guard let match = line.wholeMatch(of: plain), let number = Int(match.1) else { return nil }
        return (.ctx, match.2.map(String.init) ?? "", number)
    }
}
