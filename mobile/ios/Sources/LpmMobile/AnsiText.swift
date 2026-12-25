import SwiftUI

/// Output with the colors a program printed, in place of the raw codes, and every
/// other control code left out. Each line starts plain, as in the desktop's output.
enum AnsiText {
    private static let codes = try? NSRegularExpression(
        pattern: "\u{1B}\\[([0-9;:]*)m|\u{1B}\\[[0-9;:?<=>]*[ -/]*[@-~]|\u{1B}\\][^\u{07}\u{1B}]*(?:\u{07}|\u{1B}\\\\)?|\u{1B}[@-_]|\r"
    )

    static func attributed(_ text: String) -> AttributedString {
        guard text.contains("\u{1B}") || text.contains("\r"), let codes else { return AttributedString(text) }
        var out = AttributedString()
        for (index, line) in text.replacingOccurrences(of: "\r\n", with: "\n")
            .split(separator: "\n", omittingEmptySubsequences: false).enumerated() {
            if index > 0 { out += AttributedString("\n") }
            out += styled(String(line), codes)
        }
        return out
    }

    /// One line of it without its codes, and without their colors.
    static func plain(_ line: String) -> String {
        guard line.contains("\u{1B}") || line.contains("\r"), let codes else { return line }
        return codes.stringByReplacingMatches(in: line, range: NSRange(location: 0, length: line.utf16.count), withTemplate: "")
    }

    private static func styled(_ line: String, _ codes: NSRegularExpression) -> AttributedString {
        let whole = line as NSString
        var out = AttributedString()
        var style = AnsiStyle()
        var at = 0
        func add(upTo end: Int) {
            guard end > at else { return }
            out += style.applied(to: whole.substring(with: NSRange(location: at, length: end - at)))
        }
        for match in codes.matches(in: line, range: NSRange(location: 0, length: whole.length)) {
            add(upTo: match.range.location)
            at = match.range.location + match.range.length
            let sgr = match.range(at: 1)
            if sgr.location != NSNotFound { style.read(whole.substring(with: sgr)) }
        }
        add(upTo: whole.length)
        return out
    }
}

private struct AnsiStyle {
    private var color: Color?
    private var bold = false
    private var dim = false

    private static let palette: [Color] = [.gray, .red, .green, .yellow, .blue, .purple, .cyan, .primary]

    mutating func read(_ codes: String) {
        let numbers = codes.split(whereSeparator: { $0 == ";" || $0 == ":" }).compactMap { Int($0) }
        var i = 0
        if numbers.isEmpty { self = AnsiStyle() }
        while i < numbers.count {
            switch numbers[i] {
            case 0: self = AnsiStyle()
            case 1: bold = true
            case 2: dim = true
            case 22: (bold, dim) = (false, false)
            case 39: color = nil
            case 30...37: color = Self.palette[numbers[i] - 30]
            case 90...97: color = Self.palette[numbers[i] - 90]
            case 38, 48:
                let (parsed, used) = Self.extended(Array(numbers[(i + 1)...]))
                if numbers[i] == 38 { color = parsed ?? color }
                i += used
            default: break
            }
            i += 1
        }
    }

    private static func extended(_ rest: [Int]) -> (Color?, Int) {
        if rest.count >= 4, rest[0] == 2 {
            return (Color(red: Double(rest[1]) / 255, green: Double(rest[2]) / 255, blue: Double(rest[3]) / 255), 4)
        }
        guard rest.count >= 2, rest[0] == 5 else { return (nil, rest.count) }
        let n = rest[1]
        switch n {
        case 0..<16: return (palette[n % 8], 2)
        case 16..<232:
            let level = { (v: Int) in v == 0 ? 0 : Double(v * 40 + 55) / 255 }
            let c = n - 16
            return (Color(red: level(c / 36), green: level(c / 6 % 6), blue: level(c % 6)), 2)
        default: return (Color(white: Double((n - 232) * 10 + 8) / 255), 2)
        }
    }

    func applied(to text: String) -> AttributedString {
        var out = AttributedString(text)
        if let color { out.foregroundColor = dim ? color.opacity(0.6) : color } else if dim {
            out.foregroundColor = .secondary
        }
        if bold { out.inlinePresentationIntent = .stronglyEmphasized }
        return out
    }
}
