import SwiftUI

@main
struct LpmWatchApp: App {
    @WKApplicationDelegateAdaptor private var delegate: WatchAppDelegate

    var body: some Scene {
        WindowGroup {
            NeedsYouView()
                .environment(delegate.phone)
        }
        WKNotificationScene(controller: ReplyNotificationController.self, category: ReplyNotificationController.category)
    }
}
