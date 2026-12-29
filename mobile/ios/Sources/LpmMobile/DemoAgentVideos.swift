import Foundation

/// Demo Mode's videos asked for in a chat, kept per tab. As with an answer's, the demo
/// makes none: one goes through its steps in seconds and ends as the sample.
extension DemoServer {
    /// The first step with something to see.
    private static let scenes = 2

    /// What the agent says to a prompt that asks for a video; nil for any other.
    static func videoReply(_ prompt: String) -> String? {
        guard let about = VideoRequest.read(prompt)?.about, !about.isEmpty else { return nil }
        return "I'm making the video now. You can watch it here as soon as it's ready."
    }

    /// Has a prompt that asks for a video start one, as explaincast does.
    func demoFilm(_ id: String, _ prompt: String) {
        guard let about = VideoRequest.read(prompt)?.about, !about.isEmpty else { return }
        world.answerVideosMade += 1
        let video = "demo-agent-video-\(world.answerVideosMade)"
        world.agentVideos[id, default: []].append([
            "id": video, "title": about.split(whereSeparator: \.isNewline).first.map(String.init) ?? about,
            "stage": "making", "step": 0, "runAt": Int(Date().timeIntervalSince1970 * 1000),
        ])
        pushAgentVideos(id)
        advanceAgentVideo(id, video)
    }

    private func advanceAgentVideo(_ id: String, _ video: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.answerVideoStep) { [weak self] in
            guard let self, let at = self.world.agentVideos[id]?.firstIndex(where: { $0["id"] as? String == video }),
                  var made = self.world.agentVideos[id]?[at] else { return }
            let step = (made["step"] as? Int ?? 0) + 1
            if step < Self.answerVideoSteps {
                made["step"] = step
                made["now"] = Self.answerVideoNow(step)
                if step >= Self.scenes { made["still"] = Self.answerVideoStillPath }
                self.advanceAgentVideo(id, video)
            } else {
                made["now"] = nil
                for field in ["stage", "title", "media"] { made[field] = Self.answerVideoSample[field] }
            }
            self.world.agentVideos[id]?[at] = made
            self.pushAgentVideos(id)
        }
    }

    private func pushAgentVideos(_ id: String) {
        guard world.conversationWatches.contains(id) else { return }
        var frame = conversationFrame(id, reset: false, items: [])
        frame["agentVideos"] = world.agentVideos[id] ?? []
        push(frame)
    }
}
