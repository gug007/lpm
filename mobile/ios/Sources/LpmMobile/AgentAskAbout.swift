import SwiftUI

/// What a question is about, read off its agent's screen: a command or an edit's lines
/// in the box the conversation has for them, or else the screen's words. The desktop's
/// ConversationAskCode.
struct AgentAskAbout: View {
    let summary: AskSummary

    /// Nothing but the question itself.
    static func isEmpty(_ summary: AskSummary) -> Bool {
        summary.code == nil && summary.command == nil && summary.words == nil
    }

    var body: some View {
        if let code = summary.code {
            ConversationDiffFrame { wraps in
                ForEach(Array(code.rows.enumerated()), id: \.offset) { index, row in
                    ConversationDiffLineView(row: row, span: code.words[index], wraps: wraps)
                }
            }
            .modifier(CodeBox())
        } else if let command = summary.command {
            Text(CommandRisk.tinted(command))
                .font(.footnote.monospaced())
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(8)
                .modifier(CodeBox())
        } else if let words = summary.words {
            Text(words)
                .font(.footnote.monospaced())
                .foregroundStyle(.secondary)
        }
    }
}
