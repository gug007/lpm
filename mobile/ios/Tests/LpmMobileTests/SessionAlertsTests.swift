import SwiftUI
import UIKit
import XCTest
@testable import LpmMobile

/// A session's alert comes over an open sheet, which stays with what was typed in it.
@MainActor
final class SessionAlertsTests: XCTestCase {
    private struct Screen: View {
        let model: AppModel

        var body: some View {
            Text("List")
                .sheet(isPresented: .constant(true)) { Text("Sheet") }
                .modifier(SessionAlerts())
                .environment(model)
        }
    }

    private func wait(until done: () -> Bool) async {
        let end = Date().addingTimeInterval(8)
        while !done(), Date() < end { try? await Task.sleep(for: .milliseconds(50)) }
    }

    func testAnErrorLeavesTheSheetOpen() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let before = scene.keyWindow
        let window = UIWindow(windowScene: scene)
        let model = AppModel()
        let root = UIHostingController(rootView: Screen(model: model))
        window.rootViewController = root
        window.makeKeyAndVisible()
        defer {
            window.isHidden = true
            before?.makeKeyAndVisible()
        }
        await wait { root.presentedViewController?.transitionCoordinator == nil && root.presentedViewController != nil }
        let sheet = try XCTUnwrap(root.presentedViewController)

        model.actionError = "The Mac said no."
        await wait { sheet.presentedViewController is UIAlertController }
        let alert = try XCTUnwrap(sheet.presentedViewController as? UIAlertController)
        XCTAssertEqual(alert.title, "Couldn't complete that")
        XCTAssertEqual(alert.message, "The Mac said no.")
        XCTAssertIdentical(root.presentedViewController, sheet)
        XCTAssertNil(model.actionError)
    }
}
