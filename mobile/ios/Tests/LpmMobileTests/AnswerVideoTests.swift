import XCTest
@testable import LpmMobile

/// The desktop's conversation/answerVideo.test.ts and the store's side of it.
@MainActor
final class AnswerVideoTests: XCTestCase {
    private func video(_ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": "v", "item": "a", "depth": "steps", "stage": "making", "step": 1, "startedAt": 1].merging(extra) { $1 }
    }

    private let media: [String: Any] = ["path": "/m/v.mp4", "kind": "video", "made": true, "duration": 68.6,
                                        "chapters": [["at": 0, "title": "One"], ["at": 22, "title": "Two"]]]

    private func frame(_ extra: [String: Any]) -> ConversationUpdate {
        ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()].merging(extra) { $1 })
    }

    func testSaysTheStepItsOn() {
        let made = AnswerVideo(video())!
        XCTAssertEqual(made.depth, .steps)
        XCTAssertEqual(made.stepLabel, "Recording the voice")
        XCTAssertEqual(made.progress, 0.375)
        XCTAssertEqual(AnswerVideo(video(["step": 9]))?.stepLabel, "Putting it together")
    }

    func testSaysHowFarItIsAndWhenItsReady() {
        let at = Date(timeIntervalSince1970: 1000)
        let rendering = AnswerVideo(video(["step": 3, "now": ["label": "Rendering the video", "percent": 62, "endsAt": 1_118_000]]))!
        XCTAssertEqual(rendering.doingLabel, "Rendering the video")
        XCTAssertEqual(rendering.percentLabel, "62%")
        XCTAssertEqual(rendering.clock(since: at, at: at), "2 min left")
        XCTAssertEqual(rendering.clock(since: at, at: at.addingTimeInterval(80)), "under 1 min left")
        XCTAssertEqual(rendering.clock(since: at, at: at.addingTimeInterval(200)), "almost done")
        XCTAssertEqual(rendering.progress, 0.905, accuracy: 0.001)

        let voice = AnswerVideo(video(["now": ["label": "Recording the voice", "percent": 40]]))!
        XCTAssertEqual(voice.percentLabel, "40%")
        XCTAssertEqual(voice.stepShare, 0.4)
        let checking = AnswerVideo(video(["step": 3, "now": ["label": "Checking the video", "percent": 100]]))!
        XCTAssertEqual(checking.doingLabel, "Checking the video")
        XCTAssertNil(checking.percentLabel, "done, so there's no number to say")
        let untold = AnswerVideo(video(["startedAt": 1_000_000]))!
        XCTAssertEqual(untold.doingLabel, "Recording the voice", "a Mac that can't tell")
        XCTAssertEqual(untold.clock(since: untold.startedAt, at: at.addingTimeInterval(190)), "3 min so far")
    }

    func testShowsAPictureOfOneOnItsWayAndAStoppedOnesLast() {
        XCTAssertNil(AnswerVideo(video())?.still, "nothing to see yet, or an older Mac")
        XCTAssertEqual(AnswerVideo(video(["still": "/m/frames/02.jpg"]))?.still, "/m/frames/02.jpg")
        XCTAssertEqual(AnswerVideo(video(["stage": "failed", "still": "/m/frames/02.jpg"]))?.still, "/m/frames/02.jpg")
    }

    func testReadsAFinishedOnesTitleAndChapters() {
        let ready = AnswerVideo(video(["stage": "ready", "title": "A coupon", "media": media]))!
        XCTAssertEqual(ready.name, "A coupon")
        XCTAssertEqual(ready.chapters.map(\.text), ["One", "Two"])
        XCTAssertNil(AnswerVideo(video(["stage": "ready"])), "there's no file to watch")
        XCTAssertNil(AnswerVideo(video(["stage": "drawn by a newer Mac"])))
    }

    func testSaysWhichQualitiesAreBetter() {
        let low = AnswerVideo(video(["stage": "ready", "media": media, "quality": "low"]))!
        XCTAssertEqual(low.quality?.better, [.normal, .high])
        XCTAssertEqual(VideoQuality.high.better, [])
        XCTAssertNil(AnswerVideo(video())?.quality, "an older Mac can't be asked for one")
    }

    func testSaysWhatEachQualityIsBestAtAndThatOnlyLowGoesUnchecked() {
        XCTAssertEqual(VideoQuality.allCases.map(\.tag), ["Fastest", "5–15 min", "Sharpest"])
        XCTAssertEqual(VideoQuality.allCases.map(\.check),
                       ["On-screen text isn’t checked", "On-screen text is checked", "On-screen text is checked. Slowest."])
    }

    func testAsksForAQualityInThePromptUnlessItsTheNormalOne() {
        XCTAssertEqual(VideoRequest.build(cli: "claude", prompt: "Show checkout", quality: .low),
                       "/explaincast Show checkout --quality low")
        XCTAssertEqual(VideoRequest.build(cli: "codex", prompt: "Show checkout"), "$explaincast Show checkout")
        XCTAssertEqual(VideoRequest.build(cli: "claude", prompt: "Show checkout --quality high", quality: .low),
                       "/explaincast Show checkout --quality high")
        XCTAssertEqual(AnswerKind.video.chip(.low), "Video · Low")
        XCTAssertEqual(AnswerKind.image.chip(.low), "Image")
    }

    func testReadsTheMacsDefaultQuality() {
        let quality = { (extra: String) -> VideoQuality? in
            guard case .projects(_, _, _, _, _, _, let quality) = Wire.Inbound.parse("{\"t\":\"projects\"\(extra)}") else {
                return nil
            }
            return quality
        }
        XCTAssertEqual(quality(",\"videoQuality\":\"high\""), .high)
        XCTAssertNil(quality(",\"videoQuality\":null"))
        XCTAssertNil(quality(""))
    }

    func testSaysWhyOneStoppedElseWhereItGotTo() {
        XCTAssertEqual(AnswerVideo(video(["stage": "failed", "error": "Out of usage"]))?.failedLabel, "Out of usage")
        XCTAssertEqual(AnswerVideo(video(["stage": "failed"]))?.failedLabel, "It stopped while recording the voice")
    }

    func testAFinishedOneSaysANewerOneDidntFinish() {
        let back = AnswerVideo(video(["stage": "ready", "media": media, "unfinished": ["id": "v2", "why": "Out of usage"]]))
        XCTAssertEqual(back?.unfinished?.id, "v2")
        XCTAssertEqual(back?.unfinished?.why, "Out of usage")
        XCTAssertNil(AnswerVideo(video(["stage": "ready", "media": media]))?.unfinished)
    }

    func testAsksAboutAMomentWithTheWordsSaidThere() {
        let lines: [[String: Any]] = [["at": 1, "text": "First."], ["at": 9.5, "text": "Second."]]
        let ready = AnswerVideo(video(["stage": "ready", "media": media, "lines": lines]))!
        XCTAssertEqual(ready.ask(about: 12.9), "At 0:12 in the video (“Second.”): ")
        XCTAssertEqual(ready.ask(about: 0), "At 0:00 in the video: ")
    }

    func testKeepsVideosWhileAFrameSaysNothingAndDropsThemWithTheirConversation() {
        let store = ConversationStore()
        store.apply(frame(["reset": true]))
        XCTAssertNil(store.list("t").videos, "a Mac that makes none says nothing")
        store.apply(frame(["reset": true, "videos": [video()]]))
        store.apply(frame([:]))
        XCTAssertEqual(store.list("t").videos?.map(\.id), ["v"])
        store.apply(frame(["videos": [[String: Any]]()]))
        XCTAssertEqual(store.list("t").videos, [])
        store.apply(frame(["reset": true, "videosOff": "Videos need Claude Code or Codex"]))
        XCTAssertNil(store.list("t").videos)
        XCTAssertEqual(store.list("t").videosOff, "Videos need Claude Code or Codex")
    }

    func testTheButtonShowsWhereVideosAreMadeOrThereIsAReason() {
        let videos = ConversationVideos()
        XCTAssertFalse(videos.offered)
        videos.off = "Videos need Claude Code or Codex"
        XCTAssertTrue(videos.offered)
        videos.off = nil
        videos.made = [:]
        XCTAssertTrue(videos.offered)
    }

    func testAsksTheMacByTheTabAndTheAnswersEntry() throws {
        let read = { (text: String) in try JSONSerialization.jsonObject(with: Data(text.utf8)) as? NSDictionary }
        XCTAssertEqual(try read(Wire.answerVideo(id: "t", project: "web", item: "a", depth: "idea", quality: nil,
                                                 reqId: "1")),
                       ["t": "answerVideo", "id": "t", "project": "web", "item": "a", "depth": "idea", "reqId": "1"])
        XCTAssertEqual(try read(Wire.answerVideo(id: "t", project: "web", item: "a", depth: "idea", quality: "low",
                                                 reqId: "1")),
                       ["t": "answerVideo", "id": "t", "project": "web", "item": "a", "depth": "idea",
                        "quality": "low", "reqId": "1"])
        XCTAssertEqual(try read(Wire.answerVideoRemake(id: "t", project: "web", video: "v", quality: "high",
                                                       reqId: "3")),
                       ["t": "answerVideoRemake", "id": "t", "project": "web", "video": "v", "quality": "high",
                        "reqId": "3"])
        XCTAssertEqual(try read(Wire.answerVideoRemove(id: "t", video: "v", reqId: "2")),
                       ["t": "answerVideoRemove", "id": "t", "video": "v", "reqId": "2"])
    }

    func testTheDemosSampleIsThere() {
        XCTAssertGreaterThan(DemoServer.answerVideoFile(DemoServer.answerVideoPath)?.count ?? 0, 100_000)
        XCTAssertGreaterThan(DemoServer.answerVideoFile(DemoServer.answerVideoStillPath)?.count ?? 0, 1000)
        XCTAssertNil(DemoServer.answerVideoFile("README.md"))
    }
}
