/// Where a code block starts and ends, as the desktop reads it: more marks than three let
/// a block hold fences of its own.
enum MarkdownFence {
    /// The marks of a fence line, "```" or longer, and nil for any other line: code in
    /// backticks that opens a sentence is no fence.
    static func marks(_ line: String) -> String? {
        guard let mark = line.first, mark == "`" || mark == "~" else { return nil }
        let marks = line.prefix { $0 == mark }
        guard marks.count >= 3, mark == "~" || !line.dropFirst(marks.count).contains("`") else { return nil }
        return String(marks)
    }

    /// Whether `line` ends the block that `marks` opened.
    static func closes(_ line: String, _ marks: String) -> Bool {
        line.hasPrefix(marks) && line.allSatisfy { $0 == marks.first }
    }
}
