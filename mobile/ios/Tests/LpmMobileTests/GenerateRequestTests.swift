import XCTest
@testable import LpmMobile

@MainActor
final class GenerateRequestTests: XCTestCase {
    private func request(_ id: String, _ more: [String: Any] = [:]) -> GenerateRequest {
        GenerateRequest([
            "id": id, "kind": "image", "agent": "Claude", "project": "web", "prompt": "A fox",
            "model": "Nano Banana 2.1", "provider": "Google", "details": ["16:9"], "cost": "about 3¢",
            "cents": 3.4, "out": "generated/a-fox.png", "keyLabel": "Google Gemini", "projectGrant": true,
            "today": "Today: 1 image, 3¢",
        ].merging(more) { $1 })!
    }

    func testAnAgentsRequestsInOneProjectShareASheet() {
        let store = GenerateStore()
        store.apply([
            request("g1"), request("g2", ["details": ["1:1"]]), request("g3", ["project": "docs"]),
            request("g4", ["overLimit": true]), request("g5", ["needsKey": "gemini"]), request("g6"),
        ])
        let batch = GenerateBatch(requests: store.batch)
        XCTAssertEqual(batch.requests.map(\.id), ["g1", "g2", "g6"])
        XCTAssertEqual(store.waiting, 3)
        XCTAssertEqual(batch.title, "Claude wants to make 3 images")
        XCTAssertEqual(batch.cost, "3 images, about 10¢")
        XCTAssertEqual(batch.shared, ["Nano Banana 2.1 · Google"])
        XCTAssertEqual(batch.own(batch.requests[1]), ["1:1"])
        store.setAside(batch.requests)
        XCTAssertEqual(store.batch.map(\.id), ["g3"])
    }

    func testTheProjectsYesComesAfterThePromptsChangedHere() {
        let batch = GenerateBatch(requests: [request("g1"), request("g2"), request("g3")])
        XCTAssertEqual(batch.projectAnswers(prompts: ["g1": "A red fox", "g2": "A fox "]), [
            GenerateAnswer(id: "g1", decision: "once", prompt: "A red fox", key: ""),
            GenerateAnswer(id: "g2", decision: "project", prompt: nil, key: ""),
        ])
        XCTAssertEqual(batch.projectAnswers(prompts: ["g1": "1", "g2": "2", "g3": "3"]).map(\.decision),
                       ["once", "once", "project"])
    }

    func testAnswersGoOneAtATime() {
        let store = GenerateStore()
        let batch = GenerateBatch(requests: [request("g1"), request("g2")])
        store.apply(batch.requests)
        store.answer(batch.answers("deny", prompts: [:]))
        XCTAssertEqual(store.answering, "g1")
        store.answered(id: "g1", error: nil)
        XCTAssertEqual(store.answering, "g2")
        store.answered(id: "g2", error: "that request is gone")
        XCTAssertNil(store.answering)
        XCTAssertEqual(store.error, "that request is gone")
    }

    func testPastTheLimitOnlyTheNextOneIsOffered() {
        let past = request("g1", ["overLimit": true, "raise": 5])
        XCTAssertFalse(past.allowsProject)
        XCTAssertEqual(past.raisesTo, 5)
        XCTAssertEqual(past.primaryLabel(place: "web"), "Just this once")
        XCTAssertEqual(past.primaryDecision, "once")
        XCTAssertNil(request("g2", ["overLimit": true]).raisesTo)
    }

    func testAChangedImageIsNamed() {
        let change = request("g1", ["source": ["path": "/w/a.png", "shown": "a.png", "replaced": true]])
        XCTAssertEqual(change.title, "Claude wants to change an image")
        XCTAssertEqual(change.source?.line, "From a.png, which the new image replaces")
        XCTAssertNil(request("g2").source)
    }
}
