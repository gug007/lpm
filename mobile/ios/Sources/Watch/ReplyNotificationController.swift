import SwiftUI
import UserNotifications
import WatchKit

/// A finished turn's notification on the Watch: what the agent ended on, and
/// Reply with words to send in one tap.
final class ReplyNotificationController: WKUserNotificationHostingController<ReplyNotificationView> {
    /// The iPhone's category for a finish that takes a reply.
    static let category = "lpm.agent.reply"
    private static let replyAction = "lpm.answer.reply"

    private var content: UNNotificationContent?

    override var body: ReplyNotificationView {
        ReplyNotificationView(title: content?.title ?? "", subtitle: content?.subtitle ?? "",
                              text: content?.body ?? "")
    }

    override func didReceive(_ notification: UNNotification) {
        content = notification.request.content
    }

    override func suggestionsForResponseToAction(withIdentifier identifier: String, for notification: UNNotification,
                                                 inputLanguage: String) -> [String] {
        identifier == Self.replyAction ? WatchSuggestions.reply : []
    }
}
