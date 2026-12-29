import Foundation

/// A video on its way, of an answer or one an agent makes: which of `steps` it's on and
/// what it's doing. The desktop's videoProgress.ts.
protocol VideoInProgress {
    var step: Int { get }
    var now: AnswerVideo.Now? { get }
    var error: String? { get }
}

extension VideoInProgress {
    /// How far the step it's on is, from 0 to 1.
    var stepShare: Double { now?.percent.map { min(max($0 / 100, 0), 1) } ?? 0.5 }

    /// How far along it is, from 0 to 1.
    var progress: Double { (Double(step) + stepShare) / Double(AnswerVideo.steps.count) }

    var stepLabel: String { AnswerVideo.steps[step] }

    var doingLabel: String { now?.label ?? stepLabel }

    /// How far its step is, "62%", while that says something.
    var percentLabel: String? { now?.percent.flatMap { $0 < 100 ? "\(Int($0.rounded()))%" : nil } }

    /// "about 5 min left", or "5 min left" for a `brief` place; nil while nobody knows.
    func leftLabel(at date: Date, brief: Bool = false) -> String? {
        guard let left = now?.endsAt?.timeIntervalSince(date) else { return nil }
        if left <= 0 { return "almost done" }
        if left < 60 { return brief ? "under 1 min left" : "under a minute left" }
        return "\(brief ? "" : "about ")\(Int((left / 60).rounded())) min left"
    }

    var failedLabel: String {
        error ?? "It stopped while \(stepLabel.prefix(1).lowercased())\(stepLabel.dropFirst())"
    }
}
