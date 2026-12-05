import SwiftUI

/// Under a finished reply whose closing question offers answers: who's waiting on the
/// reader, those answers, sent as they are, and the way to write another. A question
/// that offers none gets no row. The desktop's ConversationAskedReply.
struct ConversationAskedReply: View {
    let agent: String
    let asked: ClosingQuestion
    let onSend: (String) -> Bool
    let onAnswer: () -> Void

    var body: some View {
        FlowLayout(spacing: 8, centered: true) {
            Label("\(agent) asked you a question", systemImage: "questionmark.bubble")
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .padding(.trailing, 4)
            ForEach(asked.options, id: \.self) { option in
                Button(option) { _ = onSend(option) }
                    .fontWeight(.medium)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .controlSize(.small)
                    .tint(.primary)
            }
            Button("Something else…", action: onAnswer)
                .fontWeight(.medium)
                .buttonStyle(.borderless)
        }
        .font(.footnote)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("\(agent) asked you a question")
    }
}
