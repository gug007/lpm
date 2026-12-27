import Foundation

/// A video on its way, of an answer or one an agent makes: which of `steps` it's on and
/// what it's doing. The desktop's videoProgress.ts.
protocol VideoInProgress {
    var step: Int { get }
    var now: AnswerVideo.Now? { get }
    /// A picture of it so far, on the Mac.
    var still: String? { get }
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

    /// How long until it's ready or, while nobody knows, since it was asked for.
    func clock(since: Date, at date: Date) -> String {
        if let endsAt = now?.endsAt {
            let left = endsAt.timeIntervalSince(date)
            if left <= 0 { return "almost done" }
            return left < 60 ? "under 1 min left" : "\(Int((left / 60).rounded())) min left"
        }
        let minutes = Int(date.timeIntervalSince(since) / 60)
        return minutes < 1 ? "just started" : "\(minutes) min so far"
    }

    var failedLabel: String {
        error ?? "It stopped while \(stepLabel.prefix(1).lowercased())\(stepLabel.dropFirst())"
    }
}
