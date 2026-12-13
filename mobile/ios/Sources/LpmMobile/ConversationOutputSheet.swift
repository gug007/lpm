import SwiftUI

/// A step's whole output, full screen: every line kept whole and scrolled sideways,
/// with find and copy. The conversation keeps its place behind it. A command's
/// output (`tail`) opens at its end.
struct ConversationOutputSheet: View {
    let part: ConversationPart
    let lines: [String]
    /// The output parsed as a diff, when it is one.
    let diff: ParsedDiff?
    var tail = false
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var index = 0
    @State private var copied = false

    /// Each line, or a diff's blocks of code, with what find searches.
    private var units: [(id: Int, text: String)] {
        if let diff {
            let code = diff.blocks.filter { $0.kind == .code }
            return code.map { block in (id: block.id, text: String(block.code.characters)) }
        }
        return lines.indices.map { line in (id: line, text: lines[line]) }
    }

    var body: some View {
        let matches = query.isEmpty ? [] : ConversationFind(query: query).matches(units)
        let at = matches.isEmpty ? nil : min(index, matches.count - 1)
        let find = ConversationFind(query: query, current: at.map { matches[$0] })
        NavigationStack {
            ScrollViewReader { proxy in
                content(find)
                    .onChange(of: find.current) { _, match in
                        if let match { withAnimation { proxy.scrollTo(match.unit, anchor: .center) } }
                    }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Find in Output")
            .onChange(of: query) { index = 0 }
            .navigationTitle(part.label.isEmpty ? "Output" : part.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar(count: matches.count, at: at) }
        }
    }

    @ViewBuilder
    private func content(_ find: ConversationFind) -> some View {
        if let diff {
            ScrollView(.vertical) {
                ConversationDiffView(parsed: diff, find: find).padding(12)
            }
        } else {
            ScrollView([.horizontal, .vertical]) {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(lines.indices, id: \.self) { line in
                        let text = lines[line]
                        Text(find.marked(AttributedString(text.isEmpty ? " " : text), in: line))
                            .font(.system(.footnote, design: .monospaced))
                            .fixedSize()
                            .id(line)
                    }
                }
                .padding(12)
                .textSelection(.enabled)
            }
            .defaultScrollAnchor(tail ? .bottomLeading : nil)
        }
    }

    @ToolbarContentBuilder
    private func toolbar(count: Int, at: Int?) -> some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Button(copied ? "Copied" : "Copy") {
                UIPasteboard.general.string = part.text
                copied = true
            }
        }
        ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
        if !query.isEmpty {
            ToolbarItemGroup(placement: .bottomBar) {
                Text(at.map { "\($0 + 1) of \(count)" } ?? "No Matches")
                    .font(.footnote)
                    .monospacedDigit()
                Spacer()
                Button { step(-1, from: at, of: count) } label: { Image(systemName: "chevron.up") }
                    .disabled(count < 2)
                    .accessibilityLabel("Previous Match")
                Button { step(1, from: at, of: count) } label: { Image(systemName: "chevron.down") }
                    .disabled(count < 2)
                    .accessibilityLabel("Next Match")
            }
        }
    }

    private func step(_ by: Int, from at: Int?, of count: Int) {
        guard let at else { return }
        index = (at + by + count) % count
    }
}
