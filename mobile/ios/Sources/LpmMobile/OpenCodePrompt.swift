import Foundation

enum OpenCodePrompt {
    /// OpenCode lists files for an "@" word its prompt ends in, and the list takes the
    /// Enter meant to send. A space after the word shuts it.
    static func shutFileList(_ text: String) -> String {
        text.range(of: #"(^|\s)@\S*$"#, options: .regularExpression) == nil ? text : text + " "
    }
}

extension AppModel {
    func runsOpenCode(_ terminal: String) -> Bool {
        terminals.values.contains { $0.contains { $0.id == terminal && $0.cli == "opencode" } }
    }
}
