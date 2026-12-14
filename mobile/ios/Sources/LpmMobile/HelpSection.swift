import SwiftUI
import UIKit

/// Settings' Help: feedback to the lpm team, the video lessons, what changed in
/// lpm, a rating, and telling a friend, with which versions are talking at the foot.
struct HelpSection: View {
    @Environment(AppModel.self) private var model
    let onSendFeedback: () -> Void

    static let appStoreReview = URL(string: "https://apps.apple.com/app/id6788396977?action=write-review")!

    // The link and words of the desktop's Tell a friend (`tellFriend.ts`).
    static let tellFriendLink = URL(string: "https://lpm.cx")!
    static let tellFriendMessage = "I use lpm to run my dev projects and AI coding agents in one window. It's free and open source."

    var body: some View {
        Section {
            Button(action: onSendFeedback) {
                Label("Send Feedback", systemImage: "envelope")
            }
            Link(destination: URL(string: "https://lpm.cx/lessons")!) {
                Label("Video Guides", systemImage: "play.rectangle")
            }
            Link(destination: URL(string: "https://lpm.cx/changelog")!) {
                Label("What's New in lpm", systemImage: "sparkles")
            }
            Link(destination: Self.appStoreReview) {
                Label("Rate lpm Link", systemImage: "star")
            }
            ShareLink(item: Self.tellFriendLink, message: Text(Self.tellFriendMessage)) {
                Label("Tell a Friend", systemImage: "square.and.arrow.up")
            }
        } header: {
            Text("Help")
        } footer: {
            Text(AppVersions.line(macVersion: model.macUpdate.version, demo: model.demoMode, noun: model.link.noun))
        }
    }
}

/// "lpm Link 1.85 · Mac runs lpm 0.7.62": which versions a report is about.
enum AppVersions {
    static var phone: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? ""
        return build.isEmpty || build == "1" ? version : "\(version) (\(build))"
    }

    static func line(macVersion: String?, demo: Bool, noun: String = "Mac") -> String {
        var parts = ["lpm Link \(phone)"]
        if demo {
            parts.append("Demo Mode")
        } else if let macVersion, !macVersion.isEmpty {
            parts.append("\(noun) runs lpm \(macVersion)")
        }
        return parts.joined(separator: " · ")
    }

    /// What a report carries about where it came from, and nothing about who.
    static func meta(macVersion: String?, demo: Bool, noun: String = "Mac") -> String {
        "\(line(macVersion: macVersion, demo: demo, noun: noun)) · \(UIDevice.current.model) · iOS \(UIDevice.current.systemVersion)"
    }

    static func footer(macVersion: String?, demo: Bool, noun: String = "Mac") -> String {
        "\n\n---\n" + meta(macVersion: macVersion, demo: demo, noun: noun)
    }
}
