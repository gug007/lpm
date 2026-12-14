import SwiftUI

/// What a question was answered with: a sentence and a few lines, read aloud
/// when the question was spoken. Nothing to approve.
struct TalkAnswerView: View {
    @Environment(AppModel.self) private var model
    let answer: TalkAnswer

    private var talk: TalkStore { model.talk }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            TalkHeard()
            VStack(alignment: .leading, spacing: 4) {
                Text(answer.title)
                    .font(.body.weight(.semibold))
                ForEach(Array(answer.lines.enumerated()), id: \.offset) { _, line in
                    Text(line)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            VStack(spacing: 4) {
                TalkSheetButton("Ask something else", prominent: true) { talk.askAgain() }
                TalkSheetButton("Close") { talk.close() }
            }
        }
    }
}
