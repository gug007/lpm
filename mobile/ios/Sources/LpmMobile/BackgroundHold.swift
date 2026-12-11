import UIKit

/// Keeps the app running out of sight for as long as iOS gives it, while it's on.
@MainActor
final class BackgroundHold {
    private let name: String
    private var task = UIBackgroundTaskIdentifier.invalid

    init(_ name: String) {
        self.name = name
    }

    var on: Bool {
        get { task != .invalid }
        set {
            if newValue, task == .invalid {
                task = UIApplication.shared.beginBackgroundTask(withName: name) { [weak self] in
                    MainActor.assumeIsolated { self?.on = false }
                }
            } else if !newValue, task != .invalid {
                UIApplication.shared.endBackgroundTask(task)
                task = .invalid
            }
        }
    }
}
