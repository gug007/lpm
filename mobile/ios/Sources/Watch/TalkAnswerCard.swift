import SwiftUI

/// What the Mac answered a question with: a sentence and the lines under it.
struct TalkAnswerCard: View {
    static let icon = "questionmark.bubble"

    let answer: WatchAnswer

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(answer.title)
                .font(.footnote.weight(.semibold))
            ForEach(Array(answer.lines.enumerated()), id: \.offset) { _, line in
                Text(line)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
