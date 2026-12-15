import SwiftUI

/// "#418 · dana · +120 −34 · 6 files · checks passed" under a pull request's title.
struct PrMetaLine: View {
    let number: Int
    let author: String
    let additions: Int
    let deletions: Int
    let files: Int
    let checks: PrChecks
    var draft = false

    var body: some View {
        let added = Text("+\(additions)").foregroundStyle(.green)
        let removed = Text("−\(deletions)").foregroundStyle(.red)
        let count = files == 1 ? "1 file" : "\(files) files"
        Text("#\(number) · \(author) · \(added) \(removed) · \(count)\(checksText)\(draft ? " · Draft" : "")")
            .font(.caption)
            .foregroundStyle(.secondary)
            .monospacedDigit()
            .lineLimit(2)
    }

    private var checksText: Text {
        guard checks != .none else { return Text(verbatim: "") }
        let color: Color = checks == .fail ? .red : checks == .pass ? .green : .secondary
        return Text(" · \(Text(checks.label).foregroundStyle(color))")
    }
}
