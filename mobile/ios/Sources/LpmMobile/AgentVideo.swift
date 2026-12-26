import Foundation

/// A video the chat's own agent makes, asked for in it (the desktop's
/// conversation/agentVideos.ts).
struct AgentVideo: Equatable, Identifiable, VideoInProgress {
    let id: String
    let title: String
    let stage: AnswerVideo.Stage
    /// Which of `AnswerVideo.steps` it's on.
    let step: Int
    /// When its newest run began: what it's for was asked before that.
    let runAt: Date
    let now: AnswerVideo.Now?
    /// Nil when it names none.
    let quality: VideoQuality?
    /// A picture of it so far.
    let still: String?
    let error: String?
    let media: ConversationMedia?

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, let title = o["title"] as? String,
              let stage = AnswerVideo.Stage(rawValue: o["stage"] as? String ?? ""),
              let runAt = (o["runAt"] as? NSNumber)?.doubleValue else { return nil }
        self.id = id
        self.title = title
        self.stage = stage
        self.runAt = Date(timeIntervalSince1970: runAt / 1000)
        step = min(max((o["step"] as? NSNumber)?.intValue ?? 0, 0), AnswerVideo.steps.count - 1)
        now = AnswerVideo.Now(o["now"])
        quality = VideoQuality(wire: o["quality"])
        still = o["still"] as? String
        error = o["error"] as? String
        media = (o["media"] as? [String: Any]).flatMap(ConversationMedia.init)
        if stage == .ready, media == nil { return nil }
    }

    /// Nil when a frame doesn't say.
    static func list(_ value: Any?) -> [AgentVideo]? {
        (value as? [[String: Any]])?.compactMap(AgentVideo.init)
    }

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

    private var qualityLabel: String? {
        quality.flatMap { $0 == .normal ? nil : "\($0.name) quality" }
    }

    /// What it's called under it. Of `several`, often the same one at two qualities, each
    /// says its own first.
    func caption(several: Bool) -> String {
        several ? [qualityLabel, title].compactMap { $0 }.joined(separator: " · ") : title
    }

    private func named(several: Bool) -> String {
        several ? "the video “\(title)”" + (qualityLabel.map { " (\($0.lowercased()))" } ?? "") : "the video"
    }

    /// What the chat asks its agent for a video to be stopped, or made after all.
    func stopAsk(several: Bool) -> String { "Stop making \(named(several: several))." }

    func againAsk(several: Bool) -> String {
        several ? "Try making \(named(several: true)) again. It didn’t finish."
            : "The video didn’t finish. Try making it again."
    }
}

/// The videos the agent makes for one prompt, in their place among a chat's rows.
struct AgentVideoPlace: Equatable {
    /// The prompt's entry.
    let prompt: String
    var ids: [String]
    /// When it was sent.
    let since: Date

    /// What says where the videos go, which changes far less than how far they are.
    struct Key: Equatable {
        let id: String
        let stage: AnswerVideo.Stage
        let runAt: Date
        let path: String?

        init(_ video: AgentVideo) {
            id = video.id
            stage = video.stage
            runAt = video.runAt
            path = video.media?.path
        }
    }
}

extension ConversationRow {
    /// `rows` with the videos the agent makes, each at the end of what came of the prompt
    /// its newest run is for: the agent often goes on in turns of its own while one
    /// renders, and the video stays under all of them until a reply shows the finished
    /// file. One that came to nothing goes once the person has gone on.
    static func with(_ videos: [AgentVideo], in rows: [ConversationRow],
                     items: [ConversationItem]) -> [ConversationRow] {
        var places: [(place: AgentVideoPlace, next: String?)] = []
        for video in videos {
            guard let from = items.lastIndex(where: { item in item.isPrompt && item.at.map { $0 <= video.runAt } == true }),
                  let since = items[from].at else { continue }
            let to = items[(from + 1)...].firstIndex(where: \.isPrompt)
            if video.stage == .failed, to != nil { continue }
            let came = items[from..<(to ?? items.endIndex)]
            if video.stage == .ready, let path = video.media?.path,
               came.contains(where: { $0.media.contains { $0.path == path } }) { continue }
            if let at = places.firstIndex(where: { $0.place.prompt == items[from].id }) {
                places[at].place.ids.append(video.id)
            } else {
                places.append((AgentVideoPlace(prompt: items[from].id, ids: [video.id], since: since),
                               to.map { items[$0].id }))
            }
        }
        var out = rows
        for (place, next) in places {
            var at = next.flatMap { next in out.firstIndex { $0.id == next } } ?? out.endIndex
            while at > 0, out[at - 1].isBetweenTurns { at -= 1 }
            out.insert(.videos(place), at: at)
        }
        return out
    }

    private var isBetweenTurns: Bool {
        switch self {
        case .day, .gap, .fork: return true
        default: return false
        }
    }
}
