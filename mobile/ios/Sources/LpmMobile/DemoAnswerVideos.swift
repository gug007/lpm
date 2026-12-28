import Foundation

/// Demo Mode's videos of answers (`answerVideo`, `answerVideoRemake`, `answerVideoRemove`),
/// kept per tab. The demo makes none: one goes through its steps in seconds and ends as
/// the sample both apps ship (mobile/shared/demo).
extension DemoServer {
    static let answerVideoPath = "/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice/why-checkout-checks-your-coupon-twice.mp4"
    static let answerVideoStillPath = "/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice/frames/04-again.jpg"
    static let answerVideoSteps = 4
    static let answerVideoStep = 3.0
    /// The first step with something to see.
    static let answerVideoScenes = 2

    func registerAnswerVideoHandlers() {
        register("answerVideo") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? "", item = o["item"] as? String ?? ""
            self.world.answerVideosMade += 1
            let video = "demo-video-\(self.world.answerVideosMade)"
            self.world.answerVideosBefore[video] = self.world.answerVideos[id]?
                .first { $0["item"] as? String == item && $0["stage"] as? String == "ready" }
            self.world.answerVideos[id, default: []].removeAll { $0["item"] as? String == item }
            self.world.answerVideos[id, default: []].append([
                "id": video, "item": item, "depth": o["depth"] as? String ?? "idea",
                "quality": o["quality"] as? String ?? "normal", "stage": "making", "step": 0,
                "startedAt": Int(Date().timeIntervalSince1970 * 1000),
            ])
            self.answerVideos("answerVideo", o)
            self.advanceAnswerVideo(id, video)
        }
        register("answerVideoRemake") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            self.world.answerVideosMade += 1
            let video = "demo-video-\(self.world.answerVideosMade)"
            if let at = self.world.answerVideos[id]?.firstIndex(where: { $0["id"] as? String == o["video"] as? String }) {
                self.world.answerVideosBefore[video] = self.world.answerVideos[id]?[at]
                self.world.answerVideos[id]?[at].merge([
                    "id": video, "quality": o["quality"] as? String ?? "normal", "stage": "making",
                    "step": Self.answerVideoSteps - 1, "startedAt": Int(Date().timeIntervalSince1970 * 1000),
                ]) { $1 }
                self.world.answerVideos[id]?[at]["now"] = Self.answerVideoNow(Self.answerVideoSteps - 1)
                self.world.answerVideos[id]?[at]["still"] = Self.answerVideoStillPath
            }
            self.answerVideos("answerVideoRemake", o)
            self.advanceAnswerVideo(id, video)
        }
        register("answerVideoRemove") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? "", video = o["video"] as? String ?? ""
            if let at = self.world.answerVideos[id]?.firstIndex(where: { $0["id"] as? String == video }),
               let gone = self.world.answerVideos[id]?.remove(at: at),
               gone["stage"] as? String == "making", let before = self.world.answerVideosBefore[video] {
                self.world.answerVideos[id]?.insert(before, at: at)
            }
            self.answerVideos("answerVideoRemove", o)
        }
    }

    private func answerVideos(_ t: String, _ o: [String: Any]) {
        let id = o["id"] as? String ?? ""
        push(["t": t, "id": id, "ok": true, "videos": world.answerVideos[id] ?? [], "reqId": o["reqId"] ?? ""])
    }

    /// The next step of a video, until it's ready or was taken away.
    private func advanceAnswerVideo(_ id: String, _ video: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.answerVideoStep) { [weak self] in
            guard let self, let at = self.world.answerVideos[id]?.firstIndex(where: { $0["id"] as? String == video }) else { return }
            let step = (self.world.answerVideos[id]?[at]["step"] as? Int ?? 0) + 1
            if step < Self.answerVideoSteps {
                self.world.answerVideos[id]?[at]["step"] = step
                self.world.answerVideos[id]?[at]["now"] = Self.answerVideoNow(step)
                if step >= Self.answerVideoScenes { self.world.answerVideos[id]?[at]["still"] = Self.answerVideoStillPath }
                self.advanceAnswerVideo(id, video)
            } else {
                self.world.answerVideos[id]?[at]["now"] = nil
                self.world.answerVideos[id]?[at]["still"] = nil
                self.world.answerVideos[id]?[at].merge(Self.answerVideoSample) { $1 }
            }
            guard self.world.conversationWatches.contains(id) else { return }
            var frame = self.conversationFrame(id, reset: false, items: [])
            frame["videos"] = self.world.answerVideos[id] ?? []
            self.push(frame)
        }
    }

    /// What a video at `step` says it's doing; its script has nothing to measure.
    static func answerVideoNow(_ step: Int) -> [String: Any]? {
        switch step {
        case 1: return ["label": "Recording the voice", "percent": 40]
        case 2: return ["label": "Trying the steps", "percent": 55]
        case 3: return ["label": "Rendering the video", "percent": 62,
                        "endsAt": Int((Date().timeIntervalSince1970 + answerVideoStep) * 1000)]
        default: return nil
        }
    }

    static let answerVideoSample: [String: Any] = [
        "stage": "ready",
        "title": "Why checkout checks your coupon twice",
        "media": ["path": answerVideoPath, "kind": "video", "made": true, "duration": 48.2, "poster": answerVideoStillPath,
                  "chapters": [["at": 0, "title": "When it's typed"], ["at": 9, "title": "Taken off"],
                               ["at": 22, "title": "Checked again"], ["at": 40, "title": "Why twice"]]] as [String: Any],
        "lines": [
            ["at": 0.3, "text": "You type a coupon code at checkout, and the shop checks it right away. It knows the code, today is inside its dates, and you've spent enough."],
            ["at": 8.8, "text": "So twenty percent comes off your subtotal, before tax and shipping go on. Now your total is $56.84."],
            ["at": 16.6, "text": "But you haven't ordered yet. Leave that page open for two days, and the code runs out while you're away."],
            ["at": 22.3, "text": "So when you place the order, the shop doesn't trust its first answer. It runs the same checks again. The code is still real, but this time its dates have passed."],
            ["at": 33, "text": "The coupon comes off the order, the total goes back up, and checkout tells you why. This code has run out."],
            ["at": 40.3, "text": "That's why there are two checks. The first one shows you a price. The second makes sure it's still right when you order."],
        ],
    ]

    /// The sample's own files, as `fileChunk` answers them; nil for any other path.
    static func answerVideoFile(_ path: String) -> Data? {
        switch path {
        case answerVideoPath: return demoSampleFile("answer-video", "mp4")
        case answerVideoStillPath: return demoSampleFile("answer-video", "jpg")
        default: return nil
        }
    }
}

/// A sample file, the same one the Android demo ships (mobile/shared/demo).
private func demoSampleFile(_ name: String, _ ext: String) -> Data {
    guard let url = Bundle.main.url(forResource: name, withExtension: ext, subdirectory: "demo"),
          let data = try? Data(contentsOf: url) else { return Data() }
    return data
}
