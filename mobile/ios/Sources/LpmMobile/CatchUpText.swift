import SwiftUI

/// The reply as the voice says it, the sentence it's on dark and kept in view. A view of
/// its own, so the voice's moves redraw only it.
struct CatchUpText: View {
    let store: CatchUpStore

    var body: some View {
        let blocks = Block.all(store.sentences)
        let at = store.sentence
        let block = at.flatMap { at in blocks.first { $0.sentences.contains { $0.id == at } } }
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if blocks.isEmpty {
                        Text("This reply isn't on your \(ThisDevice.noun) yet. Open the tab to read it.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(blocks) { block in
                        text(block, at: at)
                            .font(.title3)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .id(block.id)
                    }
                }
                .padding(.vertical, 4)
            }
            .scrollIndicators(.hidden)
            .onChange(of: block?.id) { _, id in
                guard let id else { return }
                withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo(id, anchor: .center) }
            }
        }
        .frame(minHeight: 88, maxHeight: .infinity)
        .id(store.current?.id)
    }

    private func text(_ block: Block, at: Int?) -> Text {
        block.sentences.enumerated().reduce(Text(verbatim: "")) { text, sentence in
            let words = (sentence.offset > 0 ? " " : "") + sentence.element.text
            return text + Text(verbatim: words).foregroundStyle(sentence.element.id == at ? .primary : .secondary)
        }
    }

    /// The sentences of one paragraph, heading or list item.
    private struct Block: Identifiable {
        let id: Int
        var sentences: [SpeechSegment]

        static func all(_ sentences: [SpeechSegment]) -> [Block] {
            sentences.reduce(into: []) { blocks, sentence in
                if blocks.last?.id == sentence.blockID {
                    blocks[blocks.count - 1].sentences.append(sentence)
                } else {
                    blocks.append(Block(id: sentence.blockID, sentences: [sentence]))
                }
            }
        }
    }
}
