import Foundation

enum OpenCodePrompt {
    /// OpenCode lists files for an "@" word its prompt ends in, and the list takes the
    /// Enter meant to send. A space after the word shuts it.
    static func shutFileList(_ text: String) -> String {
        text.range(of: #"(^|\s)@\S*$"#, options: .regularExpression) == nil ? text : text + " "
    }
}

extension AppModel {
    /// The agent CLI a terminal's tab runs, "" for none.
    func agentCli(_ terminal: String) -> String {
        tab(terminal)?.cli ?? ""
    }

    /// Whether a terminal's agent quit, leaving the tab to its shell.
    func agentEnded(_ terminal: String) -> Bool { tab(terminal)?.agentEnded == true }

    private func tab(_ terminal: String) -> TerminalInfo? {
        terminals.values.lazy.compactMap { $0.first { $0.id == terminal } }.first
    }

    func runsOpenCode(_ terminal: String) -> Bool { agentCli(terminal) == "opencode" }
}
