import SwiftUI

/// Copies a table on its own: as the Markdown it was written as for text, and as cells
/// for a spreadsheet. The desktop's ConversationTableCopy.
struct MarkdownTableCopy: View {
    let table: MarkdownTable

    var body: some View {
        CopyIconButton(text: table.markdown, html: { table.html }, label: "Copy Table",
                       size: CGSize(width: 28, height: 32), font: .caption)
    }
}

extension MarkdownTable {
    /// The lines it was written as.
    var markdown: String { source.joined(separator: "\n") }

    /// What it shows, as the cells alone.
    var html: String {
        let rows = [Self.row(header, "th")] + self.rows.map { Self.row($0, "td") }
        return "<table>\(rows.joined())</table>"
    }

    private static func row(_ cells: [String], _ tag: String) -> String {
        "<tr>\(cells.map { "<\(tag)>\(words($0))</\(tag)>" }.joined())</tr>"
    }

    /// A line break in a cell would start another row in a spreadsheet.
    private static func words(_ cell: String) -> String {
        String(MarkdownInline.render(cell).characters)
            .components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }
}
