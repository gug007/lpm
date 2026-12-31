import Foundation

/// Several requests of one agent in one project, answered at once.
extension GenerateRequest {
    /// The oldest request, with the others its agent waits for in the same project.
    /// One that needs a key or is past the limit is asked alone.
    static func askedTogether(_ requests: [GenerateRequest]) -> [GenerateRequest] {
        guard let first = requests.first, !first.asksAlone else { return Array(requests.prefix(1)) }
        return requests.filter {
            !$0.asksAlone && $0.agent == first.agent && $0.project == first.project && $0.projectGrant == first.projectGrant
        }
    }

    private var asksAlone: Bool { needsKey != nil || overLimit }

    /// What the sheet stays open for while its requests come and go.
    var sheetKey: String { asksAlone ? id : "\(agent)\n\(project)" }
}

struct GenerateBatch: Equatable {
    let requests: [GenerateRequest]

    /// "3 images", "2 images and 1 clip".
    var count: String {
        let clips = requests.filter(\.isSpeech).count
        let images = requests.count - clips
        return [images > 0 ? "\(images) image\(images == 1 ? "" : "s")" : nil,
                clips > 0 ? "\(clips) clip\(clips == 1 ? "" : "s")" : nil]
            .compactMap { $0 }.joined(separator: " and ")
    }

    var title: String {
        let changes = requests.allSatisfy { $0.source != nil }
        return "\(requests.first?.who ?? "An agent") wants to \(changes ? "change" : "make") \(count)"
    }

    /// "3 images, about 9¢".
    var cost: String {
        let cents = requests.reduce(0) { $0 + $1.cents }
        let money = cents < 1 ? "under 1¢"
            : cents < 100 ? "about \(Int(cents.rounded()))¢" : "about $\(String(format: "%.2f", cents / 100))"
        return "\(count), \(money)"
    }

    /// What the requests have in common; the rest is said beside each file.
    var shared: [String] {
        guard let first = requests.first else { return [] }
        return first.chips.filter { chip in requests.allSatisfy { $0.chips.contains(chip) } }
    }

    func own(_ request: GenerateRequest) -> [String] {
        let shared = shared
        return request.chips.filter { !shared.contains($0) }
    }

    /// The project's yes also starts what it has waiting, with the prompts as they
    /// came, so the ones changed here are answered before it.
    func projectAnswers(prompts: [String: String]) -> [GenerateAnswer] {
        let answers = requests.map { $0.answer("once", prompt: prompts[$0.id]) }
        var changed = answers.filter { $0.prompt != nil }
        guard var last = answers.first(where: { $0.prompt == nil }) ?? changed.popLast() else { return [] }
        last = GenerateAnswer(id: last.id, decision: "project", prompt: last.prompt, key: last.key)
        return changed + [last]
    }

    func answers(_ decision: String, prompts: [String: String]) -> [GenerateAnswer] {
        requests.map { $0.answer(decision, prompt: prompts[$0.id]) }
    }
}

private extension GenerateRequest {
    var chips: [String] { ["\(model) · \(provider)"] + details }
}
