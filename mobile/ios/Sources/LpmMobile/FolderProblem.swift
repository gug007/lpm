import Foundation

/// Why a typed folder path didn't open on the Mac, in the desktop's words
/// (folderPath.ts, folderError).
enum FolderProblem {
    static func words(_ raw: String, path: String) -> String {
        let path = path.trimmingCharacters(in: .whitespacesAndNewlines)
        func says(_ pattern: String) -> Bool {
            raw.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
        }
        if says(#"os error [23]\)|no such file"#) { return "There is no folder \(path) on your Mac." }
        if says("^not a directory") { return "\(path) on your Mac is a file, not a folder." }
        if says(#"os error (1|5|13)\)|permission denied"#) { return "lpm isn't allowed to open \(path) on your Mac." }
        return raw
    }
}
