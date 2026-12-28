import Foundation

/// What a question on an agent's screen is about, told as its chat's card does, from the
/// screen alone: the desktop's askSummary.ts.
struct AskSummary {
    /// What the agent wants, in the chat card's words, or else what it asks.
    var title: String
    /// The file it's about.
    var path: String?
    /// The file isn't there yet, to open.
    var isNew: Bool
    /// The lines an edit adds and removes.
    var counts: (added: Int, removed: Int)?
    /// What a command is for, under the title.
    var purpose: String?
    /// What it's about: a command, an edit's lines, or else the screen's words.
    var command: String?
    var code: AgentDialogCode?
    var words: String?
    /// What the agent says about it, under it.
    var remarks: [String] = []

    /// The questions that only ask for a yes, so a title saying what for takes nothing away.
    private static let generic = /(?:Do you want to proceed|Would you like to run the following command)\?/

    init(_ agent: String, _ dialog: AgentDialog) {
        let all = dialog.details + dialog.more
        let cut = Self.cutRemarks(all, dialog.remarks)
        let lines = cut ?? all
        let remarks = cut == nil ? [] : dialog.remarks
        let asks = AgentDialogCode.fileAsked(dialog.question)
        isNew = asks == .create

        if let code = AgentDialogCode(lines, question: dialog.question) {
            let writes = code.whole || (asks ?? .edit) != .edit
            title = "\(agent) wants to \(writes ? "write" : "edit") \((code.path as NSString).lastPathComponent)"
            path = code.path
            if !code.whole {
                counts = (code.rows.filter { $0.isCode(.add) }.count, code.rows.filter { $0.isCode(.del) }.count)
            }
            self.code = code
            self.remarks = code.after + remarks
            return
        }

        self.remarks = remarks
        let asked = AgentDialog(id: dialog.id, question: dialog.question, details: lines, options: [])
        let about = asked.about
        if let what = about.what.first, let top = lines.first,
           top.wholeMatch(of: AgentDialog.shellTitle) != nil || what.hasPrefix("$ ") {
            title = dialog.question.wholeMatch(of: Self.generic) == nil ? dialog.question : "\(agent) wants to run a command"
            purpose = asked.commandPurpose
            let command = about.what.joined(separator: "\n")
            self.command = command.hasPrefix("$ ") ? String(command.dropFirst(2)) : command
        } else {
            title = dialog.question
            words = lines.isEmpty ? nil : lines.joined(separator: "\n")
        }
    }

    /// `lines` without the remarks they end in, which the screen may have wrapped
    /// elsewhere; nil when they don't end in them.
    private static func cutRemarks(_ lines: [String], _ remarks: [String]) -> [String]? {
        let said = ConversationAsk.squeeze(remarks.joined())
        guard !said.isEmpty else { return nil }
        for i in lines.indices.reversed() {
            let tail = ConversationAsk.squeeze(lines[i...].joined())
            if tail == said { return Array(lines[..<i]) }
            if tail.count > said.count { return nil }
        }
        return nil
    }
}

/// A question's summary, kept while the question is the same, so redrawing its card
/// doesn't read it again.
final class AskSummaryKept {
    private var kept: (agent: String, dialog: AgentDialog, summary: AskSummary)?

    func of(_ agent: String, _ dialog: AgentDialog) -> AskSummary {
        if let kept, kept.agent == agent, kept.dialog == dialog { return kept.summary }
        let summary = AskSummary(agent, dialog)
        kept = (agent, dialog, summary)
        return summary
    }
}
