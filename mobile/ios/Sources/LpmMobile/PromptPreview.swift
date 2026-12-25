import Foundation

extension String {
    /// The first words of a prompt on one line, to name it by.
    var promptPreview: String {
        let line = split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return line.count > 60 ? line.prefix(59) + "…" : line
    }
}
