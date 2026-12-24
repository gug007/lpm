import Network
import XCTest
@testable import LpmMobile

final class PortCheckTests: XCTestCase {
    private func refuses(_ host: String, _ port: Int) -> Bool? {
        let answered = expectation(description: "answered")
        var refused: Bool?
        PortCheck.refuses(host: host, port: port, timeout: 1) {
            refused = $0
            answered.fulfill()
        }
        wait(for: [answered], timeout: 5)
        return refused
    }

    private func listen() throws -> NWListener {
        let listener = try NWListener(using: .tcp)
        let ready = expectation(description: "listening")
        listener.newConnectionHandler = { $0.cancel() }
        listener.stateUpdateHandler = { if case .ready = $0 { ready.fulfill() } }
        listener.start(queue: .global())
        wait(for: [ready], timeout: 5)
        return listener
    }

    func testAPortNothingListensOnRefuses() throws {
        let listener = try listen()
        let port = Int(try XCTUnwrap(listener.port).rawValue)
        XCTAssertEqual(refuses("127.0.0.1", port), false)
        let closed = expectation(description: "closed")
        listener.stateUpdateHandler = { if case .cancelled = $0 { closed.fulfill() } }
        listener.cancel()
        wait(for: [closed], timeout: 5)
        XCTAssertEqual(refuses("127.0.0.1", port), true)
    }

    func testAComputerThatIsNotThereDoesNot() {
        XCTAssertEqual(refuses("192.0.2.1", 8765), false)
    }
}
