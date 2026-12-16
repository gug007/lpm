import Foundation

/// Demo Mode's pinned messages (`conversationPin`, `conversationUnpin`), kept per tab.
extension DemoServer {
    func registerPinHandlers() {
        register("conversationPin") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? "", item = o["item"] as? String ?? ""
            let lines = (o["text"] as? String ?? "").split(separator: "\n").map { Self.plainLine(String($0)) }
                .filter { !$0.isEmpty }
            var pin: [String: Any] = ["id": item, "label": lines.first ?? "Message"]
            if let at = o["at"] as? Int { pin["at"] = at }
            let preview = lines.dropFirst().joined(separator: " ")
            if !preview.isEmpty { pin["preview"] = String(preview.prefix(160)) }
            let order = (self.world.conversations[id] ?? []).compactMap { $0["id"] as? String }
            let place = { (pin: [String: Any]) in order.firstIndex(of: pin["id"] as? String ?? "") ?? order.count }
            let others = (self.world.conversationPins[id] ?? []).filter { $0["id"] as? String != item }
            self.world.conversationPins[id] = (others + [pin]).sorted { place($0) < place($1) }
            self.answerPins("conversationPin", o)
        }
        register("conversationUnpin") { [weak self] o in
            guard let self else { return }
            self.world.conversationPins[o["id"] as? String ?? "", default: []]
                .removeAll { $0["id"] as? String == o["item"] as? String }
            self.answerPins("conversationUnpin", o)
        }
    }

    private func answerPins(_ t: String, _ o: [String: Any]) {
        let id = o["id"] as? String ?? ""
        push(["t": t, "id": id, "ok": true, "pins": world.conversationPins[id] ?? [], "reqId": o["reqId"] ?? ""])
    }

    /// A line of a message without its Markdown.
    private static func plainLine(_ line: String) -> String {
        var line = line.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "")
            .trimmingCharacters(in: .whitespaces)
        if line.hasPrefix("- ") { line = String(line.dropFirst(2)) }
        return line
    }
}
