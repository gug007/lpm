import XCTest
@testable import LpmMobile

/// The desktop's conversation/agentVideos.test.ts and the store's side of it.
@MainActor
final class AgentVideoTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1_798_000_000)
    private let file = "/v/tour/tour.mp4"

    private func item(_ id: String, _ kind: String, _ minute: Double, media: String? = nil) -> ConversationItem {
        var o: [String: Any] = ["id": id, "kind": kind, "text": id, "at": (start.timeIntervalSince1970 + minute * 60) * 1000]
        if let media { o["media"] = [["path": media, "kind": "video", "made": true]] }
        return ConversationItem(o)!
    }

    private func wire(_ minute: Double, _ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": "/v/tour", "title": "Tour", "stage": "making", "step": 2,
         "startedAt": 1, "runAt": (start.timeIntervalSince1970 + minute * 60) * 1000].merging(extra) { $1 }
    }

    private func video(_ minute: Double, _ extra: [String: Any] = [:]) -> AgentVideo { AgentVideo(wire(minute, extra))! }

    private func ready(_ minute: Double) -> AgentVideo {
        video(minute, ["stage": "ready", "media": ["path": file, "kind": "video", "made": true]])
    }

    private func placed(_ items: [ConversationItem], _ videos: [AgentVideo]) -> [String] {
        ConversationRow.with(videos.map(AgentVideoPlace.Key.init), in: ConversationRow.rows(items, live: false),
                             items: items).map(\.id)
            .filter { !$0.hasPrefix("day:") }
    }

    func testStaysUnderAllItsPromptLedTo() {
        let asked = [item("p1", "prompt", 0), item("a1", "text", 13)]
        XCTAssertEqual(placed(asked, [video(5)]), ["p1", "a1", "videos:p1"])
        XCTAssertEqual(placed(asked, [video(-5)]), ["p1", "a1"], "asked for before anything the chat holds")
        let later = asked + [item("p2", "prompt", 90), item("a2", "text", 91)]
        XCTAssertEqual(placed(later, [video(5)]), ["p1", "a1", "videos:p1", "gap:p2", "p2", "a2"])
        XCTAssertEqual(placed(later, [video(92)]).last, "videos:p2", "its newest run is for the newer prompt")
    }

    func testGivesItsPlaceToTheReplyWithTheFile() {
        let asked = [item("p1", "prompt", 0), item("a1", "text", 13)]
        XCTAssertEqual(placed(asked, [ready(12)]).last, "videos:p1")
        let told = [item("p1", "prompt", 0), item("a1", "text", 13, media: file)]
        XCTAssertEqual(placed(told, [ready(12)]), ["p1", "a1"])
        XCTAssertEqual(placed(told, [video(16)]).last, "videos:p1", "made again since")
    }

    func testLetsGoOfOneThatCameToNothingOnceThePersonWentOn() {
        let asked = [item("p1", "prompt", 0), item("a1", "text", 13)]
        let failed = video(5, ["stage": "failed"])
        XCTAssertEqual(placed(asked, [failed]).last, "videos:p1")
        XCTAssertFalse(placed(asked + [item("p2", "prompt", 20)], [failed]).contains("videos:p1"))
    }

    func testSaysHowLongAndWhichItIs() {
        let made = video(5)
        XCTAssertEqual(made.clock(since: start, at: start.addingTimeInterval(30)), "just started")
        XCTAssertEqual(made.clock(since: start, at: start.addingTimeInterval(190)), "3 min so far")
        let ends = (start.timeIntervalSince1970 + 600) * 1000
        let rendering = video(5, ["now": ["label": "Rendering the video", "percent": 62, "endsAt": ends], "quality": "high"])
        XCTAssertEqual(rendering.clock(since: start, at: start.addingTimeInterval(300)), "5 min left")
        XCTAssertEqual(rendering.clock(since: start, at: start.addingTimeInterval(570)), "under 1 min left")
        XCTAssertEqual(rendering.percentLabel, "62%")
        XCTAssertEqual(rendering.caption(several: true), "High quality · Tour")
        XCTAssertEqual(rendering.caption(several: false), "Tour")
        XCTAssertEqual(rendering.stopAsk(several: false), "Stop making the video.")
        XCTAssertEqual(rendering.stopAsk(several: true), "Stop making the video “Tour” (high quality).")
        XCTAssertNil(AgentVideo(wire(5, ["stage": "ready"])), "there's no file to watch")
    }

    func testTheRowsStayWhileItOnlyGetsFurther() {
        let items = [item("p1", "prompt", 0), item("a1", "text", 13)]
        let cache = ConversationShownCache()
        XCTAssertEqual(cache.shown(items, live: false, firstNew: nil, videos: [video(5)]).rows.last?.id, "videos:p1")
        let further = video(5, ["step": 3, "now": ["label": "Rendering the video", "percent": 40]])
        XCTAssertEqual(AgentVideoPlace.Key(further), AgentVideoPlace.Key(video(5)))
        XCTAssertNotEqual(AgentVideoPlace.Key(ready(5)), AgentVideoPlace.Key(video(5)))
        XCTAssertEqual(cache.shown(items, live: false, firstNew: nil, videos: []).rows.last?.id, "a1")
    }

    func testTheStoreKeepsThemUntilAFrameSaysOtherwise() {
        let store = ConversationStore()
        func frame(_ extra: [String: Any]) {
            store.apply(ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()]
                .merging(extra) { $1 }))
        }
        frame(["reset": true])
        XCTAssertEqual(store.list("t").agentVideos, [])
        frame(["agentVideos": [wire(5)]])
        XCTAssertEqual(store.list("t").agentVideos.map(\.title), ["Tour"])
        frame([:])
        XCTAssertEqual(store.list("t").agentVideos.count, 1)
        frame(["reset": true])
        XCTAssertEqual(store.list("t").agentVideos, [])
    }

    func testSaysAVideoGotReadyOnlyToAReaderFurtherUp() {
        let rows: [ConversationRow] = [.videos(AgentVideoPlace(prompt: "p1", ids: ["/v/tour"], since: start))]
        var away = AgentVideoReady()
        away.read([video(5)], seesEnd: false)
        XCTAssertNil(away.row(in: rows))
        away.read([ready(5)], seesEnd: false)
        XCTAssertEqual(away.row(in: rows), "videos:p1")
        XCTAssertNil(away.row(in: []), "a reply shows it now")
        away.seen()
        XCTAssertNil(away.row(in: rows))
        var there = AgentVideoReady()
        there.read([video(5)], seesEnd: true)
        there.read([ready(5)], seesEnd: true)
        XCTAssertNil(there.row(in: rows))
        var opened = AgentVideoReady()
        opened.read([ready(5)], seesEnd: false)
        XCTAssertNil(opened.row(in: rows), "it was ready before the chat opened")
    }

    func testReadsAVideoRequestBack() {
        let built = VideoRequest.build(cli: "claude", prompt: "Show checkout.\nThen the refund.", quality: .high)
        XCTAssertEqual(VideoRequest.read(built), .init(about: "Show checkout.\nThen the refund.", quality: .high))
        XCTAssertEqual(VideoRequest.read("$explaincast Show checkout"), .init(about: "Show checkout", quality: nil))
        XCTAssertEqual(VideoRequest.read("/explaincast --quality low Show it"), .init(about: "Show it", quality: .low))
        XCTAssertEqual(VideoRequest.read("/explaincast Show it --quality best"),
                       .init(about: "Show it --quality best", quality: nil))
        XCTAssertNil(VideoRequest.read("/explaincasting is fun"))
        XCTAssertNil(VideoRequest.read("What does /explaincast do?"))
        XCTAssertEqual(ConversationPinnedPrompt.said("/explaincast Show it --quality low"), "Show it")
    }
}
