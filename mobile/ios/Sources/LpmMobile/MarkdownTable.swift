import Foundation

/// A pipe table: its header's cells, how each column is aligned, and its rows, each
/// as many cells as the header has.
struct MarkdownTable {
    enum Align { case leading, center, trailing }

    let header: [String]
    let aligns: [Align]
    private(set) var rows: [[String]] = []
    /// Its lines, out of the list or quote it's in.
    private(set) var source: [String] = []

    /// The table a row of cells opens when the line under it is its delimiter row,
    /// one `---`, `:--`, `--:` or `:-:` a column.
    static func opening(header: String, delimiter: String) -> MarkdownTable? {
        guard let aligns = aligns(delimiter), let cells = cells(header), cells.count == aligns.count else { return nil }
        return MarkdownTable(header: cells, aligns: aligns, source: [header, delimiter].map(bare))
    }

    private static func bare(_ line: String) -> String {
        line.drop { $0.isWhitespace || $0 == ">" }.trimmingCharacters(in: .whitespaces)
    }

    /// Takes `line` as the table's next row, padded or cut to its columns; false
    /// when the line has no cells, which ends the table.
    mutating func add(_ line: String) -> Bool {
        guard let cells = Self.cells(line) else { return false }
        source.append(Self.bare(line))
        rows.append((0..<header.count).map { $0 < cells.count ? cells[$0] : "" })
        return true
    }

    /// A line's cells, split at its pipes but not at an escaped `\|`; nil for a
    /// line without one.
    static func cells(_ line: String) -> [String]? {
        var body = Substring(line.trimmingCharacters(in: .whitespaces))
        guard body.contains("|") else { return nil }
        if body.hasPrefix("|") { body = body.dropFirst() }
        if body.hasSuffix("|"), !body.hasSuffix("\\|") { body = body.dropLast() }
        var cells: [String] = []
        var cell = ""
        var escaped = false
        for char in body {
            if escaped {
                if char != "|" { cell.append("\\") }
                cell.append(char)
                escaped = false
            } else if char == "\\" {
                escaped = true
            } else if char == "|" {
                cells.append(cell.trimmingCharacters(in: .whitespaces))
                cell = ""
            } else {
                cell.append(char)
            }
        }
        if escaped { cell.append("\\") }
        cells.append(cell.trimmingCharacters(in: .whitespaces))
        return cells
    }

    private static func aligns(_ line: String) -> [Align]? {
        guard let cells = cells(line) else { return nil }
        var aligns: [Align] = []
        for cell in cells {
            let dashes = cell.trimmingCharacters(in: CharacterSet(charactersIn: ":"))
            guard !dashes.isEmpty, dashes.allSatisfy({ $0 == "-" }) else { return nil }
            let left = cell.hasPrefix(":"), right = cell.hasSuffix(":")
            aligns.append(left && right ? .center : right ? .trailing : .leading)
        }
        return aligns
    }
}
