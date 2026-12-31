import Foundation

/// One error or failed request of a mini app's page, however many times it came.
struct ActionPageError: Identifiable, Equatable {
    enum Kind: String {
        case error, rejection, console, request

        var label: String {
            switch self {
            case .error: return "Uncaught error"
            case .rejection: return "Unhandled promise rejection"
            case .console: return "console.error"
            case .request: return "Failed request"
            }
        }

        /// What broke the page first: crashes, then failed requests, then what it logged.
        var rank: Int {
            switch self {
            case .error, .rejection: return 0
            case .request: return 1
            case .console: return 2
            }
        }
    }

    let id: Int
    let kind: Kind
    let message: String
    /// What a failed request asked for, "GET https://…"; empty for the rest.
    let request: String
    let file: String
    let line: Int?
    let column: Int?
    let stack: String
    var count: Int

    /// Where it was: the whole path, or just the file.
    func place(short: Bool = false) -> String {
        guard !file.isEmpty else { return "" }
        let name = short ? file.split(separator: "/").last.map(String.init) ?? file : file
        return ([name] + [line, line == nil ? nil : column].compactMap { $0.map(String.init) })
            .joined(separator: ":")
    }

    /// A failed request on one line, which its scheme would only take room on.
    var shortRequest: String {
        request.replacingOccurrences(of: "(^|\\s)https?://", with: "$1", options: .regularExpression)
    }

    /// All of it, as the open row shows it.
    var details: String {
        [message, request, place(), stack].filter { !$0.isEmpty }.joined(separator: "\n\n")
    }

    /// As an agent is told it.
    var told: String {
        [
            "\(kind.label)\(count > 1 ? " (\(count) times)" : ""): \(message)",
            request,
            file.isEmpty ? "" : "at \(place())",
            stack.isEmpty ? "" : "Stack:\n\(stack)",
        ].filter { !$0.isEmpty }.joined(separator: "\n")
    }
}

/// What went wrong on a mini app's page, as `page-errors.js` in it tells. The page
/// could post one itself, so what arrives is text, cut in size and number here.
struct ActionPageErrors: Equatable {
    private static let maxReport = 64 * 1024
    private static let maxErrors = 50

    private(set) var errors: [ActionPageError] = []
    /// How many came that aren't in `errors`.
    private(set) var more = 0
    /// Made up anew by each document, so two pages' keys never mix.
    private var page = ""
    private var left = ""

    var isEmpty: Bool { errors.isEmpty }

    var label: String { errors.count == 1 ? "1 error on this page" : "\(errors.count) errors on this page" }

    var worstFirst: [ActionPageError] {
        errors.enumerated().sorted { ($0.element.kind.rank, $0.offset) < ($1.element.kind.rank, $1.offset) }
            .map(\.element)
    }

    /// The first report of an error is whole; a later one says only how many times
    /// it came by then.
    mutating func take(_ message: String) {
        guard message.utf16.count <= Self.maxReport,
              let sent = try? JSONSerialization.jsonObject(with: Data(message.utf8)) as? [String: Any],
              let report = sent[ActionPopupPage.errorsHandler] as? [String: Any],
              let from = report["page"] as? String, from != left else { return }
        if from != page {
            page = from
            clear()
        }
        for told in (report["errors"] as? [[String: Any]] ?? []).prefix(Self.maxErrors) {
            guard let key = (told["key"] as? NSNumber)?.intValue else { continue }
            let count = max((told["count"] as? NSNumber)?.intValue ?? 1, 1)
            if let known = errors.firstIndex(where: { $0.id == key }) {
                errors[known].count = count
            } else if errors.count < Self.maxErrors, let new = Self.error(key, count, told) {
                errors.append(new)
            }
        }
        more = max((report["more"] as? NSNumber)?.intValue ?? 0, 0)
    }

    mutating func clear() {
        errors = []
        more = 0
    }

    /// Another page takes this one's place; what this one still had to say is dropped.
    mutating func startOver() {
        left = page
        page = ""
        clear()
    }

    private static func error(_ key: Int, _ count: Int, _ told: [String: Any]) -> ActionPageError? {
        guard let kind = (told["kind"] as? String).flatMap(ActionPageError.Kind.init) else { return nil }
        func text(_ field: String, _ max: Int) -> String {
            let said = (told[field] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return said.count > max ? said.prefix(max) + "…" : said
        }
        let message = text("message", 1000)
        return ActionPageError(
            id: key, kind: kind, message: message.isEmpty ? "An error with no message" : message,
            request: text("request", 521), file: text("file", 500),
            line: (told["line"] as? NSNumber)?.intValue, column: (told["column"] as? NSNumber)?.intValue,
            stack: text("stack", 4000), count: count)
    }
}
