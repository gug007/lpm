import SwiftUI

/// One line of a diff that takes notes, wrapped to the screen: its number on the
/// deeper tint, its +/- marker and code. A line with your note on it is marked
/// at its edge.
struct DiffLineRow: View {
    let line: DiffCodeLine
    let noted: Bool

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            Text(line.number)
                .foregroundStyle(noted ? Color.white : Color(uiColor: .secondaryLabel))
                .frame(maxHeight: .infinity, alignment: .top)
                .background(noted ? Color.accentColor : Color(uiColor: DiffPalette.gutterUI(line.kind)))
            Text(line.kind.marker)
            Text(line.code)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.trailing, 12)
        }
        .font(Font(DiffTypography.codeFont))
        .background(DiffPalette.rowUI(line.kind).map { Color(uiColor: $0) } ?? .clear)
        .fixedSize(horizontal: false, vertical: true)
        .contentShape(Rectangle())
    }
}
