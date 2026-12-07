import UserNotifications
import WatchConnectivity
import WatchKit

/// Shows lpm's notifications while lpm Link is open on the Watch, which
/// watchOS would otherwise keep quiet, and refreshes the list with each one.
/// In the background it takes the lists the iPhone leaves, for the
/// complication: a Watch app in the background can't message the iPhone.
final class WatchAppDelegate: NSObject, WKApplicationDelegate, UNUserNotificationCenterDelegate {
    let phone = PhoneLink()

    private var waking: [WKWatchConnectivityRefreshBackgroundTask] = []

    func applicationDidFinishLaunching() {
        UNUserNotificationCenter.current().delegate = self
        phone.onSettled = { [weak self] in self?.settle() }
    }

    func handle(_ backgroundTasks: Set<WKRefreshBackgroundTask>) {
        for task in backgroundTasks {
            switch task {
            case let connectivity as WKWatchConnectivityRefreshBackgroundTask:
                waking.append(connectivity)
                settle()
            default:
                task.setTaskCompletedWithSnapshot(false)
            }
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        Task { @MainActor in await self.phone.refresh() }
        completionHandler([.banner, .list, .sound])
    }

    /// A button that opens the app on the iPhone ("Review Changes", "Open Tab")
    /// opens it here instead, where the list shows what needs you.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        Task { @MainActor in await self.phone.refresh() }
        completionHandler()
    }

    /// Ends a wake for WatchConnectivity once nothing it carries is still on the way.
    private func settle() {
        let session = WCSession.default
        guard !waking.isEmpty, session.activationState == .activated, !session.hasContentPending else { return }
        waking.forEach { $0.setTaskCompletedWithSnapshot(false) }
        waking = []
    }
}
