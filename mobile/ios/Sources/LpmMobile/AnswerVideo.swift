import Foundation

/// How far into an answer its video goes, as the desktop's card lists them.
enum AnswerVideoDepth: String, CaseIterable, Identifiable {
    case idea, steps, code

    static let storageKey = "conversation.videoDepth"

    var id: String { rawValue }

    var name: String {
        switch self {
        case .idea: return "Main idea"
        case .steps: return "Step by step"
        case .code: return "Through the code"
        }
    }

    var length: String { self == .idea ? "1 min" : "2–3 min" }
}

/// A video explaining one answer, which the Mac makes in the background and keeps with
/// the session (the desktop's conversation/answerVideo.ts).
struct AnswerVideo: Equatable, Identifiable, VideoInProgress {
    enum Stage: String { case making, ready, failed }

    /// A chapter's title, or words said, and the second it starts at.
    struct Mark: Equatable, Hashable {
        let at: Double
        let text: String
    }

    /// A newer one that was to take this one's place and didn't finish, until it's dismissed.
    struct Unfinished: Equatable {
        let id: String
        let why: String

        init?(_ value: Any?) {
            guard let o = value as? [String: Any], let id = o["id"] as? String, let why = o["why"] as? String else { return nil }
            self.id = id
            self.why = why
        }
    }

    /// What it's doing now, as far as the Mac can tell: a share of the step it's on, and
    /// when the video will be ready.
    struct Now: Equatable {
        let label: String
        /// 100 once the step is done.
        let percent: Double?
        let endsAt: Date?

        init?(_ value: Any?) {
            guard let o = value as? [String: Any], let label = o["label"] as? String, !label.isEmpty else { return nil }
            self.label = label
            percent = (o["percent"] as? NSNumber)?.doubleValue
            endsAt = (o["endsAt"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) }
        }
    }

    static let steps = ["Writing the script", "Recording the voice", "Drawing the scenes", "Putting it together"]

    let id: String
    /// The answer's entry.
    let item: String
    let depth: AnswerVideoDepth
    /// Nil from a Mac that can't be asked for one.
    let quality: VideoQuality?
    let stage: Stage
    /// Which of `steps` it's on.
    let step: Int
    let startedAt: Date
    let now: Now?
    let title: String?
    let still: String?
    let error: String?
    let unfinished: Unfinished?
    let media: ConversationMedia?
    let chapters: [Mark]
    /// What it says.
    let lines: [Mark]

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, let item = o["item"] as? String,
              let stage = Stage(rawValue: o["stage"] as? String ?? "") else { return nil }
        self.id = id
        self.item = item
        self.stage = stage
        depth = AnswerVideoDepth(rawValue: o["depth"] as? String ?? "") ?? .idea
        quality = VideoQuality(wire: o["quality"])
        step = min(max((o["step"] as? NSNumber)?.intValue ?? 0, 0), Self.steps.count - 1)
        startedAt = (o["startedAt"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) } ?? .now
        now = Now(o["now"])
        title = o["title"] as? String
        still = o["still"] as? String
        error = o["error"] as? String
        unfinished = Unfinished(o["unfinished"])
        let media = o["media"] as? [String: Any]
        self.media = media.flatMap(ConversationMedia.init)
        chapters = Self.marks(media?["chapters"], "title")
        lines = Self.marks(o["lines"], "text")
        if stage == .ready, self.media == nil { return nil }
    }

    /// Nil when a frame doesn't say.
    static func list(_ value: Any?) -> [AnswerVideo]? {
        (value as? [[String: Any]])?.compactMap(AnswerVideo.init)
    }

    var name: String { title ?? "A video of this answer" }

    var longestLine: String { lines.max { $0.text.count < $1.text.count }?.text ?? "" }

    func line(at second: Double) -> String? { lines.last { $0.at <= second }?.text }

    /// The question a moment of the video starts in the composer. It carries the words said
    /// there, since the agent in the chat hasn't seen the video.
    func ask(about second: Double) -> String {
        let time = Self.clock(second)
        return line(at: second).map { "At \(time) in the video (“\($0)”): " } ?? "At \(time) in the video: "
    }

    static func clock(_ seconds: Double) -> String {
        MacKeepAwake.clock(max(seconds, 0), rounding: .down)
    }

    private static func marks(_ value: Any?, _ key: String) -> [Mark] {
        (value as? [[String: Any]] ?? []).compactMap { o in
            guard let at = (o["at"] as? NSNumber)?.doubleValue, let text = o[key] as? String else { return nil }
            return Mark(at: at, text: text)
        }
    }
}

extension Wire {
    static func answerVideo(id: String, project: String, item: String, depth: String, quality: String?,
                            reqId: String) -> String {
        var o: [String: Any] = ["t": "answerVideo", "id": id, "project": project, "item": item, "depth": depth,
                                "reqId": reqId]
        o["quality"] = quality
        return json(o)
    }
    static func answerVideoRemake(id: String, project: String, video: String, quality: String,
                                  reqId: String) -> String {
        json(["t": "answerVideoRemake", "id": id, "project": project, "video": video, "quality": quality,
              "reqId": reqId])
    }
    static func answerVideoRemove(id: String, video: String, reqId: String) -> String {
        json(["t": "answerVideoRemove", "id": id, "video": video, "reqId": reqId])
    }
}
