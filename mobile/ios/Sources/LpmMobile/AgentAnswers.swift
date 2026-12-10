import Foundation

/// One answer a terminal's agent gave, as the raw markdown it wrote, so a copy
/// keeps tables and code fences. `at` is unix millis, nil when the transcript
/// record carried no timestamp. `media` is the pictures and videos it names, as
/// its conversation shows them.
struct RecentAnswer {
    let text: String
    let at: Int?
    let media: [ConversationMedia]

    init(_ o: [String: Any]) {
        text = o["text"] as? String ?? ""
        at = o["at"] as? Int
        media = (o["media"] as? [[String: Any]] ?? []).compactMap(ConversationMedia.init)
    }

    /// The first meaningful line, stripped of markdown furniture, so a row reads
    /// like a sentence rather than a heading marker. Mirrors the desktop's
    /// answerPreview.
    var preview: String {
        for line in text.split(separator: "\n") {
            let plain = line.drop { " \t#>*`-".contains($0) }.trimmingCharacters(in: .whitespaces)
            if !plain.isEmpty { return plain }
        }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

extension Wire {
    static func answers(id: String, project: String, limit: Int, reqId: String) -> String {
        json(["t": "answers", "id": id, "project": project, "limit": limit, "reqId": reqId])
    }
}
