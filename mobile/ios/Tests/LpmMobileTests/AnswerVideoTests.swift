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

    func testReadsAFinishedOnesLengthAndChapters() {
        let ready = AnswerVideo(video(["stage": "ready", "title": "A coupon", "media": media]))!
        XCTAssertEqual(ready.name, "A coupon")
        XCTAssertEqual(ready.lengthLabel, "1:08 · 2 chapters")
        XCTAssertEqual(ready.chapters.map(\.text), ["One", "Two"])
        XCTAssertNil(AnswerVideo(video(["stage": "ready"])), "there's no file to watch")
        XCTAssertNil(AnswerVideo(video(["stage": "drawn by a newer Mac"])))
    }

    func testSaysWhyOneStoppedElseWhereItGotTo() {
        XCTAssertEqual(AnswerVideo(video(["stage": "failed", "error": "Out of usage"]))?.failedLabel, "Out of usage")
        XCTAssertEqual(AnswerVideo(video(["stage": "failed"]))?.failedLabel, "It stopped while recording the voice")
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
        videos.off = "Videos are made on a Mac."
        XCTAssertTrue(videos.offered)
        videos.off = nil
        videos.made = [:]
        XCTAssertTrue(videos.offered)
    }

    func testAsksTheMacByTheTabAndTheAnswersEntry() throws {
        let read = { (text: String) in try JSONSerialization.jsonObject(with: Data(text.utf8)) as? NSDictionary }
        XCTAssertEqual(try read(Wire.answerVideo(id: "t", project: "web", item: "a", depth: "idea", reqId: "1")),
                       ["t": "answerVideo", "id": "t", "project": "web", "item": "a", "depth": "idea", "reqId": "1"])
        XCTAssertEqual(try read(Wire.answerVideoRemove(id: "t", video: "v", reqId: "2")),
                       ["t": "answerVideoRemove", "id": "t", "video": "v", "reqId": "2"])
    }

    func testTheDemosSampleIsThere() {
        XCTAssertGreaterThan(DemoServer.answerVideoFile(DemoServer.answerVideoPath)?.count ?? 0, 100_000)
        XCTAssertGreaterThan(DemoServer.answerVideoFile(DemoServer.answerVideoStillPath)?.count ?? 0, 1000)
        XCTAssertNil(DemoServer.answerVideoFile("README.md"))
    }
}
