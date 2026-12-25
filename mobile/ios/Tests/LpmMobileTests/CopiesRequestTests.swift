import XCTest
@testable import LpmMobile

@MainActor
final class CopiesRequestTests: XCTestCase {
    private let project = Project(["name": "web", "label": "web"])

    private func asked(_ labels: [String], runsHere: Bool = false) -> CopiesRequest {
        var options = DuplicateOptions()
        options.count = labels.count
        options.labels = labels
        options.abouts = labels.map { "About \($0)" }
        options.prompt = "Fix it"
        return CopiesRequest(project: project, options: options, runsHere: runsHere)
    }

    private func reply(to request: CopiesRequest?, left: Int?, error: String?) -> DuplicateReply {
        var o: [String: Any] = ["t": "duplicate", "ok": error == nil]
        o["reqId"] = request?.id
        o["left"] = left
        o["error"] = error
        o["warning"] = error == nil ? "Stopped after 2 — No space left on device" : nil
        return DuplicateReply(o)
    }

    func testNoneMadeOpensTheSheetAgainAsItWas() throws {
        let request = asked(["a", "b"])
        let left = try XCTUnwrap(CopiesLeft(request, left: 2))
        XCTAssertEqual(left.button, "Edit and try again")
        let model = AppModel()
        model.resume(left)
        XCTAssertEqual(model.copiesAgain?.id, request.id)
    }

    func testSomeMadeAsksForTheOthersAsTheyWereTyped() throws {
        let left = try XCTUnwrap(CopiesLeft(asked(["a", "b", "c"]), left: 2))
        XCTAssertEqual(left.button, "Make the other 2")
        guard case .rest(let rest) = left else { return XCTFail("not the rest") }
        XCTAssertEqual(rest.options.count, 2)
        XCTAssertEqual(rest.options.labels, ["b", "c"])
        XCTAssertEqual(rest.options.abouts, ["About b", "About c"])
        XCTAssertEqual(rest.options.prompt, "Fix it")
        XCTAssertEqual(CopiesLeft(asked(["a", "b"]), left: 1)?.button, "Make the other one")
    }

    func testThePromptThatRanInItsOwnTabIsntAskedForAgain() {
        XCTAssertEqual(CopiesLeft(asked(["a", "b"], runsHere: true), left: 2)?.button, "Make the other 2")
    }

    func testNothingIsOfferedWithoutACountOfWhatIsLeft() {
        XCTAssertNil(CopiesLeft(asked(["a", "b"]), left: nil))
        XCTAssertNil(CopiesLeft(asked(["a", "b"]), left: 0))
        XCTAssertNil(CopiesLeft(asked(["a", "b"]), left: 3))
        XCTAssertNil(CopiesLeft(nil, left: 2))
    }

    func testTheAnswerIsToldWithItsWayOnOnce() {
        let model = AppModel()
        let request = asked(["a", "b", "c"])
        model.copiesAsked[request.id] = request
        model.copiesDone(reply(to: request, left: 1, error: nil))
        XCTAssertEqual(model.copiesStopped?.title, "Heads up")
        XCTAssertEqual(model.copiesStopped?.left.button, "Make the other one")
        XCTAssertNil(model.notice)

        model.copiesStopped = nil
        model.copiesDone(reply(to: request, left: 3, error: "No space left on device"))
        XCTAssertNil(model.copiesStopped)
        XCTAssertEqual(model.actionError, "No space left on device")
    }
}
