import Foundation

/// A part of a step cut to its end or its start. The desktop's conversation/cutPart.ts.
extension ConversationPart {
    var isCut: Bool { earlier > 0 || later > 0 }

    /// "28,900 earlier characters aren't shown"; nil for a part that's whole.
    var missing: String? {
        guard isCut else { return nil }
        let count = earlier > 0 ? earlier : later
        let number = count.formatted(.number.locale(Locale(identifier: "en_US")))
        return "\(number) \(earlier > 0 ? "earlier" : "more") \(count == 1 ? "character isn't" : "characters aren't") shown"
    }
}

/// The way to all of a part that was cut.
struct ConversationPartRest {
    /// All it says, for copying.
    let read: () async throws -> String
    /// Shows the step's parts whole.
    let show: () async throws -> Void
}

extension ConversationStore {
    /// Reads the whole of `item`'s part at `index`, for one that's cut.
    func rest(_ source: AnswerSource, _ item: ConversationItem, _ index: Int) -> ConversationPartRest {
        ConversationPartRest(read: {
            let parts = try await self.requestParts(source, item, whole: true)
            guard parts.indices.contains(index) else { throw CocoaError(.fileReadUnknown) }
            return parts[index].text
        }, show: { try await self.loadWhole(source, item) })
    }

    /// All of the command `item` ran, which its line may only name or start; nil when it
    /// couldn't be read.
    func readCommand(_ source: AnswerSource, _ item: ConversationItem) async -> String? {
        if case .parts(let held)? = detail(source, item), let part = held.command, !part.isCut { return part.text }
        guard let parts = try? await requestParts(source, item, whole: true) else { return nil }
        return parts.command?.text ?? item.tool?.subject
    }
}

extension [ConversationPart] {
    /// What a command's step ran.
    var command: ConversationPart? { first { $0.label == "Command" } }
}
