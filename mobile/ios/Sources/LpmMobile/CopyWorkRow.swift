import SwiftUI

/// Something only a copy has, with the first files behind its count.
struct CopyWorkRow: View {
    let work: CopyRemoval.Work

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(work.text).foregroundStyle(.orange)
            ForEach(CopyRemoval.shown(work.paths), id: \.self) { path in
                Text(path)
                    .font(.footnote.monospaced())
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
            }
        }
    }
}
