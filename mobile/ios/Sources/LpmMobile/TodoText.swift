import Foundation

/// A to-do's text in words and images. An image rides in it as its path on the
/// Mac, bare or in the double quotes a paste gives one with spaces; the desktop
/// reads it the same way (todoImages.ts) and shows each as "Image N".
enum TodoText {
    struct Part: Equatable {
        let text: String
        /// The image's path, numbered from 1 through the text; nil for words.
        let image: String?
        let index: Int
    }

    private static let imageExtensions = [
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tif", ".tiff", ".heic", ".heif", ".svg",
    ]

    static func label(_ index: Int) -> String { "Image \(index)" }

    static func parts(_ text: String, from first: Int = 1) -> [Part] {
        var out: [Part] = []
        var index = first
        var last = text.startIndex
        var at = text.startIndex
        while let start = text[at...].firstIndex(where: { !$0.isWhitespace }) {
            let (end, word) = quoted(text, from: start) ?? {
                let end = text[start...].firstIndex(where: \.isWhitespace) ?? text.endIndex
                return (end, String(text[start..<end]))
            }()
            if isImage(word) {
                if last < start { out.append(Part(text: String(text[last..<start]), image: nil, index: 0)) }
                out.append(Part(text: String(text[start..<end]), image: word, index: index))
                index += 1
                last = end
            }
            at = end
        }
        if last < text.endIndex { out.append(Part(text: String(text[last...]), image: nil, index: 0)) }
        return out
    }

    /// The text with each image named the way the desktop's chip reads.
    static func labeled(_ text: String, from first: Int = 1) -> String {
        parts(text, from: first).map { $0.image == nil ? $0.text : label($0.index) }.joined()
    }

    static func images(_ text: String) -> [String] {
        parts(text).compactMap(\.image)
    }

    /// The path in a double-quoted word starting at `start`, and where the word ends.
    private static func quoted(_ text: String, from start: String.Index) -> (String.Index, String)? {
        guard text[start] == "\"" else { return nil }
        var path = ""
        var i = text.index(after: start)
        while i < text.endIndex {
            let c = text[i]
            if c == "\"" {
                let end = text.index(after: i)
                return end == text.endIndex || text[end].isWhitespace ? (end, path) : nil
            }
            if c.isNewline { return nil }
            let next = text.index(after: i)
            if c == "\\", next < text.endIndex, text[next] == "\"" || text[next] == "\\" {
                path.append(text[next])
                i = text.index(after: next)
            } else {
                path.append(c)
                i = next
            }
        }
        return nil
    }

    private static func isImage(_ path: String) -> Bool {
        let lower = path.lowercased()
        guard imageExtensions.contains(where: lower.hasSuffix) else { return false }
        return path.hasPrefix("/") || path.hasPrefix("\\\\") || isDrivePath(path)
    }

    private static func isDrivePath(_ path: String) -> Bool {
        let c = Array(path.prefix(3))
        return c.count == 3 && c[0].isASCII && c[0].isLetter && c[1] == ":" && (c[2] == "\\" || c[2] == "/")
    }
}
