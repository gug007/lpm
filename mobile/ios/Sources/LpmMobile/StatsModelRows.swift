import Foundation

/// One model of the Stats screen's list (the desktop's `modelRows.ts`).
struct UsageModelRow: Identifiable, Equatable {
    let id: String
    let name: String
    let provider: String
    let tokens: Int
    /// Of every model's tokens together.
    let share: Double
    /// At API list prices; nil when lpm has no price for it.
    let cost: Double?

    var shareText: String { share < 0.005 ? "<1%" : formatPercent(share) }

    var costText: String {
        guard let cost else { return "No known price" }
        return cost < 0.005 ? "<$0.01" : formatUsd(cost)
    }
}

/// A logged model id as people know the model: "claude-haiku-4-5-20251001" is
/// "Haiku 4.5", "gpt-5.6-sol" is "GPT-5.6 Sol". Anything else keeps its id.
func usageModelName(_ model: String) -> String {
    let id = model.replacing(#/[-@](\d{8}|\d{4}-\d{2}-\d{2})(?!\d)/#, with: "", maxReplacements: 1)
    let names = [claudeModelName(id), olderClaudeName(id), gptName(id)]
    return names.first { !$0.isEmpty } ?? id
}

/// Ids from before Claude 4 name the version first: "claude-3-5-sonnet".
private func olderClaudeName(_ id: String) -> String {
    guard let found = id.firstMatch(of: #/claude-(\d+(?:-\d+)?)-([a-z]+)/#.ignoresCase()) else { return "" }
    return "\(titled(found.2)) \(found.1.replacing("-", with: "."))"
}

/// "gpt-5.1-codex-max" is "GPT-5.1 Codex Max".
private func gptName(_ id: String) -> String {
    guard let found = id.wholeMatch(of: #/gpt-(\d+(?:\.\d+)*)((?:-[a-z]+)*)/#.ignoresCase()) else { return "" }
    return (["GPT-\(found.1)"] + found.2.split(separator: "-").map(titled)).joined(separator: " ")
}

private func titled(_ word: Substring) -> String {
    word.prefix(1).uppercased() + word.dropFirst().lowercased()
}

/// The models in view, the one that cost the most first. One without a price is
/// placed by the stand-in rate the total counts it at.
func usageModelRows(_ models: [UsageBreakdown]) -> [UsageModelRow] {
    struct Sum {
        let name: String
        let provider: String
        var tokens = 0
        var estimate = 0.0
        var priced = true
    }
    var sums: [String: Sum] = [:]
    for model in models where model.tokens.totalTokens > 0 {
        let provider = model.provider ?? ""
        let name = usageModelName(model.key)
        var sum = sums["\(provider):\(name)"] ?? Sum(name: name, provider: provider)
        sum.tokens += model.tokens.totalTokens
        sum.estimate += estimateModelCost(model.tokens, model.key, provider: model.provider,
                                          fast: model.fast, longContext: model.longContext)
        sum.priced = sum.priced && hasListedRate(model.key)
        sums["\(provider):\(name)"] = sum
    }
    let total = Double(max(1, sums.values.reduce(0) { $0 + $1.tokens }))
    return sums
        .sorted { a, b in
            if a.value.estimate != b.value.estimate { return a.value.estimate > b.value.estimate }
            if a.value.tokens != b.value.tokens { return a.value.tokens > b.value.tokens }
            return a.key < b.key
        }
        .map { key, sum in
            UsageModelRow(id: key, name: sum.name, provider: sum.provider, tokens: sum.tokens,
                          share: Double(sum.tokens) / total, cost: sum.priced ? sum.estimate : nil)
        }
}
