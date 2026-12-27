import SwiftUI

/// A pipe table as the desktop draws one: the header in semibold, a rule under each
/// row, each column aligned as its delimiter row says, on a faint card. Wider than
/// the screen, it scrolls sideways rather than squeezing its columns. Copy sits right of
/// its header row.
struct MarkdownTableView: View {
    let table: MarkdownTable
    var link: ((String) -> URL?)?

    var body: some View {
        TableWithCopy {
            ScrollView(.horizontal, showsIndicators: false) { grid }
                .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            MarkdownTableCopy(table: table)
        }
    }

    private var grid: some View {
        Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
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

    private func cell(_ text: String, column: Int) -> some View {
        CellWidth(limit: 260) {
            Text(MarkdownInline.render(text, link: link))
                .font(.callout)
                .multilineTextAlignment(Self.textAlignment(table.aligns[column]))
        }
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
}

/// A cell no wider than `limit`, wrapped there: the fixed-size grid measures it
/// unproposed, and a plain `maxWidth` frame would then report one line's height and
/// let the wrapped lines spill over the rows below.
private struct CellWidth: Layout {
    let limit: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let text = subviews.first else { return .zero }
        let width = min(text.sizeThatFits(.unspecified).width, limit)
        return text.sizeThatFits(ProposedViewSize(width: width, height: nil))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: nil))
    }
}

/// The table no wider than its columns, and Copy right after it.
private struct TableWithCopy: Layout {
    private static let gap: CGFloat = 4

    private func sizes(_ proposal: ProposedViewSize, _ subviews: Subviews) -> (table: CGSize, copy: CGSize) {
        let copy = subviews[1].sizeThatFits(.unspecified)
        let whole = subviews[0].sizeThatFits(.unspecified)
        let room = (proposal.width ?? .infinity) - Self.gap - copy.width
        return (CGSize(width: max(0, min(whole.width, room)), height: whole.height), copy)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let (table, copy) = sizes(proposal, subviews)
        return CGSize(width: table.width + Self.gap + copy.width, height: max(table.height, copy.height))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let (table, _) = sizes(ProposedViewSize(width: bounds.width, height: nil), subviews)
        subviews[0].place(at: bounds.origin, proposal: ProposedViewSize(table))
        subviews[1].place(at: CGPoint(x: bounds.minX + table.width + Self.gap, y: bounds.minY), proposal: .unspecified)
    }
}
