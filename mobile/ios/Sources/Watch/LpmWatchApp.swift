import SwiftUI

@main
struct LpmWatchApp: App {
    @WKApplicationDelegateAdaptor private var delegate: WatchAppDelegate
    @State private var phone = PhoneLink()

    var body: some Scene {
        WindowGroup {
            NeedsYouView()
                .environment(phone)
                .onAppear {
                    delegate.onNotification = { [phone] in Task { await phone.refresh() } }
                }
        }
        WKNotificationScene(controller: ReplyNotificationController.self, category: ReplyNotificationController.category)
    }
}
