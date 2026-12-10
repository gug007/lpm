import Foundation

/// JSON that keeps its objects' keys in the order they were written, which
/// JSONSerialization's dictionaries lose: a pasted MCP server's environment keeps
/// its order, and the JSON lpm writes reads as JavaScript's `JSON.stringify` would.
indirect enum OrderedJSON: Equatable {
    case object([(String, OrderedJSON)])
    case array([OrderedJSON])
    case string(String)
    case number(Double)
    case bool(Bool)
    case null

    static func == (a: OrderedJSON, b: OrderedJSON) -> Bool {
        a.text() == b.text()
    }

    var string: String? {
        if case .string(let s) = self { return s }
        return nil
    }

    var object: [(String, OrderedJSON)]? {
        if case .object(let o) = self { return o }
        return nil
    }

    var array: [OrderedJSON]? {
        if case .array(let a) = self { return a }
        return nil
    }

    subscript(key: String) -> OrderedJSON? {
        object?.first { $0.0 == key }?.1
    }

    /// The value `text` holds, or nil when it isn't JSON.
    static func parse(_ text: String) -> OrderedJSON? {
        var reader = Reader(chars: Array(text.unicodeScalars))
        reader.space()
        guard let value = reader.value() else { return nil }
        reader.space()
        return reader.at == reader.chars.count ? value : nil
    }

    /// As `JSON.stringify(value)`, or with `indent`, `JSON.stringify(value, null, indent)`.
    func text(indent: Int = 0) -> String {
        var out = ""
        write(&out, indent: indent, depth: 0)
        return out
    }

    private func write(_ out: inout String, indent: Int, depth: Int) {
        let pad = { (d: Int) in indent > 0 ? "\n" + String(repeating: " ", count: indent * d) : "" }
        switch self {
        case .null: out += "null"
        case .bool(let b): out += b ? "true" : "false"
        case .number(let n):
            out += n.rounded() == n && abs(n) < 1e15 ? String(Int64(n)) : String(n)
        case .string(let s): out += Self.quoted(s)
        case .array(let items):
            guard !items.isEmpty else { out += "[]"; return }
            out += "["
            for (i, item) in items.enumerated() {
                out += (i > 0 ? "," : "") + pad(depth + 1)
                item.write(&out, indent: indent, depth: depth + 1)
            }
            out += pad(depth) + "]"
        case .object(let pairs):
            guard !pairs.isEmpty else { out += "{}"; return }
            out += "{"
            for (i, (key, value)) in pairs.enumerated() {
                out += (i > 0 ? "," : "") + pad(depth + 1) + Self.quoted(key) + (indent > 0 ? ": " : ":")
                value.write(&out, indent: indent, depth: depth + 1)
            }
            out += pad(depth) + "}"
        }
    }

    static func quoted(_ s: String) -> String {
        var out = "\""
        for c in s.unicodeScalars {
            switch c {
            case "\"": out += "\\\""
            case "\\": out += "\\\\"
            case "\n": out += "\\n"
            case "\r": out += "\\r"
            case "\t": out += "\\t"
            case "\u{08}": out += "\\b"
            case "\u{0C}": out += "\\f"
            default:
                if c.value < 0x20 {
                    out += String(format: "\\u%04x", c.value)
                } else {
                    out.unicodeScalars.append(c)
                }
            }
        }
        return out + "\""
    }

    private struct Reader {
        let chars: [Unicode.Scalar]
        var at = 0

        mutating func space() {
            while at < chars.count, [" ", "\n", "\r", "\t"].contains(chars[at]) { at += 1 }
        }

        mutating func value() -> OrderedJSON? {
            guard at < chars.count else { return nil }
            switch chars[at] {
            case "{": return object()
            case "[": return array()
            case "\"": return string().map(OrderedJSON.string)
            case "t": return word("true", .bool(true))
            case "f": return word("false", .bool(false))
            case "n": return word("null", .null)
            default: return number()
            }
        }

        private mutating func word(_ w: String, _ v: OrderedJSON) -> OrderedJSON? {
            let scalars = Array(w.unicodeScalars)
            guard at + scalars.count <= chars.count, Array(chars[at..<at + scalars.count]) == scalars else { return nil }
            at += scalars.count
            return v
        }

        private mutating func number() -> OrderedJSON? {
            let start = at
            while at < chars.count, "+-0123456789.eE".unicodeScalars.contains(chars[at]) { at += 1 }
            var text = ""
            text.unicodeScalars.append(contentsOf: chars[start..<at])
            guard !text.isEmpty, let n = Double(text) else { return nil }
            return .number(n)
        }

        private mutating func string() -> String? {
            at += 1
            var out = ""
            while at < chars.count {
                let c = chars[at]
                at += 1
                if c == "\"" { return out }
                guard c == "\\" else {
                    guard c.value >= 0x20 else { return nil }
                    out.unicodeScalars.append(c)
                    continue
                }
                guard at < chars.count else { return nil }
                let e = chars[at]
                at += 1
                switch e {
                case "\"", "\\", "/": out.unicodeScalars.append(e)
                case "n": out += "\n"
                case "r": out += "\r"
                case "t": out += "\t"
                case "b": out += "\u{08}"
                case "f": out += "\u{0C}"
                case "u":
                    guard let unit = hex() else { return nil }
                    if (0xD800..<0xDC00).contains(unit), at + 1 < chars.count, chars[at] == "\\", chars[at + 1] == "u" {
                        at += 2
                        guard let low = hex(), let s = Unicode.Scalar(0x10000 + ((unit - 0xD800) << 10) + (low - 0xDC00))
                        else { return nil }
                        out.unicodeScalars.append(s)
                    } else {
                        out.unicodeScalars.append(Unicode.Scalar(unit) ?? "\u{FFFD}")
                    }
                default: return nil
                }
            }
            return nil
        }

        private mutating func hex() -> UInt32? {
            guard at + 4 <= chars.count else { return nil }
            var text = ""
            text.unicodeScalars.append(contentsOf: chars[at..<at + 4])
            at += 4
            return UInt32(text, radix: 16)
        }

        private mutating func array() -> OrderedJSON? {
            at += 1
            var items: [OrderedJSON] = []
            space()
            if at < chars.count, chars[at] == "]" { at += 1; return .array(items) }
            while true {
                space()
                guard let item = value() else { return nil }
                items.append(item)
                space()
                guard at < chars.count else { return nil }
                if chars[at] == "," { at += 1; continue }
                if chars[at] == "]" { at += 1; return .array(items) }
                return nil
            }
        }

        private mutating func object() -> OrderedJSON? {
            at += 1
            var pairs: [(String, OrderedJSON)] = []
            space()
            if at < chars.count, chars[at] == "}" { at += 1; return .object(pairs) }
            while true {
                space()
                guard at < chars.count, chars[at] == "\"", let key = string() else { return nil }
                space()
                guard at < chars.count, chars[at] == ":" else { return nil }
                at += 1
                space()
                guard let item = value() else { return nil }
                if let i = pairs.firstIndex(where: { $0.0 == key }) { pairs[i].1 = item } else { pairs.append((key, item)) }
                space()
                guard at < chars.count else { return nil }
                if chars[at] == "," { at += 1; continue }
                if chars[at] == "}" { at += 1; return .object(pairs) }
                return nil
            }
        }
    }
}
