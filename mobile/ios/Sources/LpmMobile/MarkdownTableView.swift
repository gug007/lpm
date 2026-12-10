import SwiftUI

/// A pipe table as the desktop draws one: the header in semibold, a rule under each
/// row, each column aligned as its delimiter row says, on a faint card. Wider than
/// the screen, it scrolls sideways rather than squeezing its columns.
struct MarkdownTableView: View {
    let table: MarkdownTable
    var link: ((String) -> URL?)?

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
                GridRow {
                    ForEach(table.header.indices, id: \.self) { column in
                        cell(table.header[column], column: column)
                            .fontWeight(.semibold)
                            .gridColumnAlignment(Self.alignment(table.aligns[column]))
                    }
                }
                ForEach(table.rows.indices, id: \.self) { row in
                    Divider()
                    GridRow {
                        ForEach(table.rows[row].indices, id: \.self) { column in
                            cell(table.rows[row][column], column: column)
                        }
                    }
                }
            }
            .fixedSize()
            .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
    }

    private func cell(_ text: String, column: Int) -> some View {
        Text(MarkdownInline.render(text, link: link))
            .font(.callout)
            .multilineTextAlignment(Self.textAlignment(table.aligns[column]))
            .frame(maxWidth: 260, alignment: Self.frameAlignment(table.aligns[column]))
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
    }

    private static func alignment(_ align: MarkdownTable.Align) -> HorizontalAlignment {
        switch align {
        case .leading: return .leading
        case .center: return .center
        case .trailing: return .trailing
        }
    }

    private static func textAlignment(_ align: MarkdownTable.Align) -> TextAlignment {
        switch align {
        case .leading: return .leading
        case .center: return .center
        case .trailing: return .trailing
        }
    }

    private static func frameAlignment(_ align: MarkdownTable.Align) -> Alignment {
        switch align {
        case .leading: return .leading
        case .center: return .center
        case .trailing: return .trailing
        }
    }
}
