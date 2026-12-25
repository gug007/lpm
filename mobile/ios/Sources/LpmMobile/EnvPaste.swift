import Foundation

/// One environment-variable row in the service form. `id` is stable so SwiftUI
/// keeps focus while the user edits either field.
struct EnvRow: Identifiable, Equatable {
    let id = UUID()
    var key = ""
    var value = ""
}

/// Lines copied from a .env file, pasted into a variable's KEY. Mirrors the
/// desktop's `envPaste`.
enum EnvPaste {
    static let hint = "Paste .env lines into KEY to add several at once."

    private static let assignment = try! NSRegularExpression(
        pattern: #"^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_.-]*)[ \t]*="#
            + #"(?:[ \t]*"((?:\\[\s\S]|[^"\\])*)"|[ \t]*'([^']*)'|([^\r\n]*))"#,
        options: .anchorsMatchLines)

    /// The variables in the text, in its order; a name written twice keeps its last
    /// value, as it does when the file is loaded.
    static func parse(_ text: String) -> [EnvRow] {
        let source = text as NSString
        var found: [EnvRow] = []
        for match in assignment.matches(in: text, range: NSRange(location: 0, length: source.length)) {
            func group(_ i: Int) -> String? {
                let range = match.range(at: i)
                return range.location == NSNotFound ? nil : source.substring(with: range)
            }
            guard let key = group(1) else { continue }
            let value = group(2).map(unescaped) ?? group(3) ?? uncommented(group(4) ?? "")
            if let at = found.firstIndex(where: { $0.key == key }) {
                found[at].value = value
            } else {
                found.append(EnvRow(key: key, value: value))
            }
        }
        return found
    }

    /// The rows after an edit to one row's KEY, nil when the edit stands as typed: lines
    /// pasted into it become rows, and a Return leaves the name on its one line.
    static func edited(_ rows: [EnvRow], at id: UUID, from old: String, to new: String) -> [EnvRow]? {
        guard let at = rows.firstIndex(where: { $0.id == id }) else { return nil }
        let original = rows
        var rows = rows
        if let text = pastedText(from: old, to: new) {
            var pasted = parse(text)
            rows[at].key = old
            if pasted.isEmpty {
                // Pasted over the name that was there.
                pasted = parse(new)
                rows[at].key = ""
                rows[at].value = ""
            }
            if !pasted.isEmpty { return adding(pasted, to: rows, at: id) }
            rows = original
        }
        guard new.contains(where: \.isNewline) else { return nil }
        rows[at].key = new.filter { !$0.isNewline }
        return rows
    }

    /// `rows` with the pasted ones in: a name already there takes its new value, and
    /// the rest land at `id`, in its place while its value is still blank.
    static func adding(_ pasted: [EnvRow], to rows: [EnvRow], at id: UUID) -> [EnvRow] {
        var left = pasted
        var result: [EnvRow] = []
        var landing = rows.count
        for row in rows {
            var row = row
            if row.id == id {
                landing = result.count
                if row.key.isEmpty, row.value.isEmpty { continue }
                landing += 1
            }
            if let at = left.firstIndex(where: { $0.key == row.key }) { row.value = left.remove(at: at).value }
            result.append(row)
        }
        result.insert(contentsOf: left, at: min(landing, result.count))
        return result
    }

    private static func unescaped(_ value: String) -> String {
        var result = ""
        var characters = value.makeIterator()
        while let c = characters.next() {
            guard c == "\\", let next = characters.next() else { result.append(c); continue }
            switch next {
            case "n": result.append("\n")
            case "r": result.append("\r")
            case "t": result.append("\t")
            case "\"", "\\", "$": result.append(next)
            default: result.append(c); result.append(next)
            }
        }
        return result
    }

    /// A # starts a comment only after a space: #fff and a URL's #part are values.
    private static func uncommented(_ value: String) -> String {
        value.replacingOccurrences(of: #"\s#.*$"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }
}
