import Foundation

/// An action's command with its answers filled in, as the Mac's `cmd_inputs.rs`
/// fills them: each one quoted for the spot its `{{key}}` sits in, so it stays one
/// piece of data. Only for showing; the Mac fills in the one it runs.
enum ActionCommand {
    private enum Spot { case bare, double, single, group }

    private static let dots = "••••••"

    /// The command a run is about to use, its secret answers as dots.
    static func shown(_ action: Action, _ values: [String: String]) -> String {
        var answers = values
        var marks: [String] = []
        // A mark needs no quoting, so the dots don't end up in quotes of their own.
        for input in action.inputs where input.isSecret && !(values[input.key] ?? "").isEmpty {
            let mark = "__lpm_secret_\(marks.count)__"
            marks.append(mark)
            answers[input.key] = mark
        }
        return marks
            .reduce(filled(action.cmd, answers)) { $0.replacingOccurrences(of: $1, with: dots) }
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func filled(_ command: String, _ values: [String: String]) -> String {
        let cmd = Array(command)
        var out = ""
        var stack: [Spot] = []
        var i = 0
        while i < cmd.count {
            let spot = stack.last ?? .bare
            if let (name, length) = token(cmd, at: i) {
                let raw = name.hasSuffix("|raw")
                if let answer = values[raw ? String(name.dropLast(4)) : name] {
                    out += raw ? answer : quoted(answer, spot)
                    i += length
                    continue
                }
            }
            let c = cmd[i]
            if c == "`", spot != .single, let end = backtickEnd(cmd, i) {
                let body = unescaped(cmd[(i + 1)..<end], inDouble: spot == .double)
                out += "`" + escaped(filled(body, values), inDouble: spot == .double) + "`"
                i = end + 1
                continue
            }
            var length = 1
            switch (spot, c) {
            case (.single, "'"), (.double, "\""), (.group, ")"):
                stack.removeLast()
            case (.single, _):
                break
            case (_, "\\"):
                length = min(2, cmd.count - i)
            case (_, "$") where i + 1 < cmd.count && cmd[i + 1] == "(":
                stack.append(.group)
                length = 2
            case (.double, _):
                break
            case (_, "'"):
                stack.append(.single)
            case (_, "\""):
                stack.append(.double)
            case (_, "("):
                stack.append(.group)
            default:
                break
            }
            out += String(cmd[i..<(i + length)])
            i += length
        }
        return out
    }

    private static func token(_ cmd: [Character], at i: Int) -> (name: String, length: Int)? {
        guard i + 1 < cmd.count, cmd[i] == "{", cmd[i + 1] == "{",
              let close = cmd[(i + 2)...].firstIndex(of: "}"),
              close + 1 < cmd.count, cmd[close + 1] == "}" else { return nil }
        return (String(cmd[(i + 2)..<close]), close + 2 - i)
    }

    private static func quoted(_ answer: String, _ spot: Spot) -> String {
        if answer.range(of: "^[A-Za-z0-9_@%+=:,./-]+$", options: .regularExpression) != nil { return answer }
        let inner = answer.replacingOccurrences(of: "'", with: "'\\''")
        switch spot {
        case .double: return answer.isEmpty ? "" : "\"'\(inner)'\""
        case .single: return inner
        case .bare, .group: return "'\(inner)'"
        }
    }

    private static func backtickEnd(_ cmd: [Character], _ open: Int) -> Int? {
        var j = open + 1
        while j < cmd.count {
            if cmd[j] == "\\" { j += 1 } else if cmd[j] == "`" { return j }
            j += 1
        }
        return nil
    }

    private static func special(_ c: Character, _ inDouble: Bool) -> Bool {
        c == "\\" || c == "`" || c == "$" || (inDouble && c == "\"")
    }

    private static func unescaped(_ body: ArraySlice<Character>, inDouble: Bool) -> String {
        var out = ""
        var i = body.startIndex
        while i < body.endIndex {
            if body[i] == "\\", i + 1 < body.endIndex, special(body[i + 1], inDouble) { i += 1 }
            out.append(body[i])
            i += 1
        }
        return out
    }

    private static func escaped(_ body: String, inDouble: Bool) -> String {
        body.reduce(into: "") { out, c in
            if special(c, inDouble) { out.append("\\") }
            out.append(c)
        }
    }
}
