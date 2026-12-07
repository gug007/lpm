import UserNotifications
import WatchKit

/// Shows lpm's notifications while lpm Link is open on the Watch, which
/// watchOS would otherwise keep quiet, and refreshes the list with each one.
final class WatchAppDelegate: NSObject, WKApplicationDelegate, UNUserNotificationCenterDelegate {
    var onNotification: (@MainActor () -> Void)?

    func applicationDidFinishLaunching() {
        UNUserNotificationCenter.current().delegate = self
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        Task { @MainActor in self.onNotification?() }
        completionHandler([.banner, .list, .sound])
    }

    /// A button that opens the app on the iPhone ("Review Changes", "Open Tab")
    /// opens it here instead, where the list shows what needs you.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        Task { @MainActor in self.onNotification?() }
        completionHandler()
    }
}
