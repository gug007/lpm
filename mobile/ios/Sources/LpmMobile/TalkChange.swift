import Foundation

/// What a change said to a plan did, for the plan's subtitle (desktop `talk/change.ts`).
extension TalkPlan {
    private static let fields: [(words: String, changed: (TalkPlan, TalkPlan) -> Bool)] = [
        ("the project", { $0.project != $1.project }),
        ("where it runs", { $0.place != $1.place }),
        ("the name", {
            $0.label.trimmingCharacters(in: .whitespacesAndNewlines)
                != $1.label.trimmingCharacters(in: .whitespacesAndNewlines)
        }),
        ("the agent", { $0.agent != $1.agent || $0.tab != $1.tab }),
        ("the model", { $0.model != $1.model || $0.effort != $1.effort }),
        ("when", { $0.when != $1.when || $0.at != $1.at || $0.repeats != $1.repeats }),
        ("the steps", { $0.steps != $1.steps }),
        ("the prompt", {
            $0.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
                != $1.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        }),
    ]

    func changeSummary(from before: TalkPlan) -> String {
        if before.kind != kind { return kind == .parts ? "Added to the plan" : "Changed the kind of plan" }
        if kind == .parts && before.parts.count != parts.count {
            return parts.count > before.parts.count ? "Added to the plan" : "Took part of the plan out"
        }
        let pairs = kind == .parts ? Array(zip(before.parts, parts)) : [(before, self)]
        let words = Self.fields.filter { field in
            pairs.contains { $0.kind != $1.kind || field.changed($0, $1) }
        }.map(\.words)
        return words.isEmpty ? "Nothing changed" : "Changed \(AgentsSpoken.listed(words))"
    }
}
