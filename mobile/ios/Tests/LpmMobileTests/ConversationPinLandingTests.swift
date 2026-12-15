import SwiftUI
import XCTest
@testable import LpmMobile

/// Where the chat stops when a pin leads to its message: a little over it.
@MainActor
final class ConversationPinLandingTests: XCTestCase {
    @Observable
    fileprivate final class Chat {
        var reveal: ConversationReveal?
        /// The row whose folded messages show.
        var opened: Int?
        @ObservationIgnored var tops: [String: CGFloat] = [:]
    }

    private struct ChatView: View {
        let chat: Chat
        private let rows = (0..<60).map { "row\($0)" }

        var body: some View {
            FollowingScrollView(follow: 0, entries: rows, reveal: chat.reveal, above: ConversationPinsBar.room) {
                LazyVStack(alignment: .leading, spacing: 10) {
                    ForEach(0..<60, id: \.self) { row in
                        VStack(spacing: 0) {
                            message("row\(row)", height: row % 3 == 0 ? 60 : 130)
                            if chat.opened == row {
                                ForEach(0..<40, id: \.self) { message("folded\($0)", height: 50) }
                            }
                        }
                        .id("row\(row)")
                    }
                }
            }
        }

        private func message(_ id: String, height: CGFloat) -> some View {
            Text(id)
                .frame(height: height)
                .overlay(alignment: .top) { ConversationPinTop(id: id) }
                .onGeometryChange(for: CGFloat.self) { $0.frame(in: .scrollView).minY } action: { chat.tops[id] = $0 }
        }
    }

    private func go(to pin: String, in row: Int, _ chat: Chat) async throws {
        chat.reveal = ConversationReveal("row\(row)", within: ConversationPinTop.id(pin))
        try await Task.sleep(for: .milliseconds(500))
        XCTAssertEqual(try XCTUnwrap(chat.tops[pin]), ConversationPinsBar.room, accuracy: 1, pin)
    }

    func testLandsALittleOverTheMessageNearFarAndFolded() async throws {
        let chat = Chat()
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = UIHostingController(rootView: ChatView(chat: chat))
        window.makeKeyAndVisible()
        defer { window.isHidden = true }
        try await Task.sleep(for: .milliseconds(500))
        for row in [50, 4, 30, 31] { try await go(to: "row\(row)", in: row, chat) }
        chat.opened = 12
        try await go(to: "folded25", in: 12, chat)
        try await go(to: "folded3", in: 12, chat)
    }
}
