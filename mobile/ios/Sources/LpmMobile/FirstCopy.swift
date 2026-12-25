import Foundation

/// "Run in duplicates" as it was asked for, of whose runs this terminal is the first: the
/// prompt's tab then, and what it runs.
struct FirstCopy: Identifiable {
    let tab: ComposerTab
    let run: DuplicateRun

    var id: UUID { tab.id }
    /// A file of the prompt never reached the Mac, so no run gets it.
    var lostFile: Bool { tab.attachments.contains(where: \.isFailed) }

    /// `total` counts this terminal. Nil while a file is still on its way to the Mac.
    init?(_ tab: ComposerTab, total: Int, terminal: TerminalInfo?) {
        guard !tab.attachments.contains(where: \.isPending) else { return nil }
        self.tab = tab
        run = DuplicateRun(prompt: tab.text, copies: total - 1, files: tab.attachments.compactMap(\.macPath),
                           action: terminal?.action ?? "", agent: terminal?.cli ?? "")
    }
}

extension ComposerStore {
    /// Sends this terminal its run, `prompt` as edited in the sheet; true once it went. What
    /// it wasn't sent stays in the field: all of it when the prompt is blank or can't go.
    func sendFirstCopy(_ first: FirstCopy, prompt: String, send: (String) -> Bool) -> Bool {
        let body = first.run.body(prompt)
        guard !body.isEmpty, send(body) else { return false }
        afterSend(SentDraft(uploaded: first.tab))
        return true
    }
}
