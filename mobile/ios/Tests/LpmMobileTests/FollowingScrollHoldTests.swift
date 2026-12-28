import SwiftUI
import XCTest
@testable import LpmMobile

/// A list at its end as the reader opens and shuts things in it: what they open to more
/// than fits stays where they tapped it, and the list goes on following all else.
@MainActor
final class FollowingScrollHoldTests: XCTestCase {
    @Observable
    fileprivate final class Chat {
        var rows = (0..<20).map { "row\($0)" }
        /// How tall what's under a row is, for those that have something open.
        var open: [String: CGFloat] = [:]
        var sending: [String] = []
        @ObservationIgnored var tops: [String: CGFloat] = [:]
        @ObservationIgnored var toggles = ReaderToggles()
    }

    private struct ChatView: View {
        let chat: Chat

        var body: some View {
            FollowingScrollView(follow: chat.rows, sending: chat.sending, entries: chat.rows, onNearStart: {}) {
                LazyVStack(spacing: 0) {
                    ForEach(chat.rows, id: \.self) { Row(chat: chat, id: $0) }
                }
            }
            .frame(height: 700)
        }
    }

    private struct Row: View {
        @Environment(\.readerToggles) private var readerToggles
        let chat: Chat
        let id: String

        var body: some View {
            VStack(spacing: 0) {
                Text(id).frame(height: 60)
                if let height = chat.open[id] { Color.gray.frame(height: height) }
            }
            .frame(maxWidth: .infinity)
            .id(id)
            .onGeometryChange(for: CGFloat.self) { $0.frame(in: .scrollView).minY } action: { chat.tops[id] = $0 }
            .onAppear { chat.toggles = readerToggles }
        }
    }

    private let chat = Chat()
    private let row = "row12"
    private var window: UIWindow?

    override func setUp() async throws {
        // The first test can start before the app has its scene.
        for _ in 0..<50 where scene == nil { try await Task.sleep(for: .milliseconds(100)) }
        let scene = try XCTUnwrap(scene)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = UIHostingController(rootView: ChatView(chat: chat))
        window.makeKeyAndVisible()
        self.window = window
        try await settle()
        try atEnd("at first")
    }

    override func tearDown() async throws {
        window?.isHidden = true
        window = nil
    }

    func testShutAgainTheListFollows() async throws {
        let top = try XCTUnwrap(chat.tops[row])
        tap(opening: 900)
        try await settle()
        try stays(at: top)
        tap(opening: nil)
        try await settle()
        try stays(at: top)
        land("next")
        try await settle()
        try atEnd("what landed next")
    }

    func testWhatFitsKeepsTheEndInView() async throws {
        tap(opening: 100)
        try await settle()
        try atEnd("opened")
        XCTAssertGreaterThan(try XCTUnwrap(chat.tops[row]), 0)
    }

    func testOpenedAsTheListScrollsToWhatLandedItStays() async throws {
        land("next")
        try await Task.sleep(for: .milliseconds(50))
        tap(opening: 900)
        try await settle()
        try isHeld()
    }

    func testOpenedOnceTheListHasScrolledToWhatLandedItStays() async throws {
        for landed in 0..<3 {
            land("next\(landed)")
            try await settle()
            let top = try XCTUnwrap(chat.tops[row])
            tap(opening: 900)
            try await settle()
            try stays(at: top)
            tap(opening: nil)
            try await settle()
            try atEnd("shut")
        }
    }

    func testWhatIsReadWhileTheListScrollsToItsSpinnerStays() async throws {
        tap(opening: 30)
        try await Task.sleep(for: .milliseconds(50))
        fill(900)
        try await settle()
        try isHeld()
    }

    func testWhatGrowsAfterATouchThatOpenedNothingIsFollowed() async throws {
        land("edit")
        try await Task.sleep(for: .milliseconds(200))
        touch()
        chat.open["edit"] = 900
        try await settle()
        try atEnd("its diff")
    }

    func testAPromptSentWhileDetailsAreReadIsFollowed() async throws {
        tap(opening: 30)
        try await settle()
        chat.sending = ["prompt"]
        land("prompt")
        try await settle()
        fill(900)
        try await settle()
        try atEnd("read")
        land("answer")
        try await settle()
        try atEnd("the answer")
    }

    private func settle() async throws { try await Task.sleep(for: .milliseconds(800)) }

    private func land(_ id: String) { chat.rows.append(id) }

    private func touch() {
        guard let list = scroller?.view, let top = chat.tops[row] else { return }
        scroller?.touched(list.contentOffset.y + top + 30)
        scroller?.lifted()
    }

    private func tap(opening height: CGFloat?) {
        touch()
        chat.toggles(opens: height != nil)
        chat.open[row] = height
    }

    private func fill(_ height: CGFloat) {
        chat.toggles.filled()
        chat.open[row] = height
    }

    private var scene: UIWindowScene? { UIApplication.shared.connectedScenes.first as? UIWindowScene }

    private var scroller: Scroller? { chat.toggles.list as? Scroller }

    private func stays(at top: CGFloat, line: UInt = #line) throws {
        XCTAssertEqual(try XCTUnwrap(chat.tops[row]), top, accuracy: 1, line: line)
    }

    /// On screen, wherever the scroll it was opened in had come to.
    private func isHeld(line: UInt = #line) throws {
        XCTAssertGreaterThan(try XCTUnwrap(chat.tops[row]), 0, line: line)
        XCTAssertGreaterThan(try toEnd, 300, line: line)
    }

    private func atEnd(_ message: String, line: UInt = #line) throws {
        XCTAssertEqual(try toEnd, 0, accuracy: 2, message, line: line)
    }

    /// How far the list is from its end.
    private var toEnd: CGFloat {
        get throws {
            let list = try XCTUnwrap(scroller?.view)
            return list.contentSize.height + list.adjustedContentInset.bottom - list.bounds.height - list.contentOffset.y
        }
    }
}
