import SwiftUI

/// The line under an account that has reached a limit or is close to one, wherever
/// one is picked: "5-hour limit hit, resets in 1h 45m", in the desktop menus' words.
struct AccountLimit: Equatable {
    let text: String
    /// Used up, red; otherwise close to it, amber.
    let hit: Bool

    /// A menu draws its text in one gray, so the color goes into the row's icon.
    var menuIcon: Image {
        let symbol = "exclamationmark.triangle.fill"
        guard let image = UIImage(systemName: symbol),
              let color = ActionTint(hit ? "red" : "amber")?.accent else { return Image(systemName: symbol) }
        return Image(uiImage: image.withTintColor(UIColor(color), renderingMode: .alwaysOriginal))
    }
}

/// The limit a reading waits longest for, else the fullest one from
/// `usageNearLimit` on; nil while both windows have room. `now` is unix millis.
func accountLimit(_ data: ProviderLimits?, now: Double) -> AccountLimit? {
    guard let data else { return nil }
    let windows = [("weekly", data.weekly), ("5-hour", data.noFiveHour ? nil : data.fiveHour)]
        .compactMap { name, win in liveWindow(win, now: now).map { (name: name, win: $0) } }
    func most(_ rank: (LimitWindow) -> Double) -> (name: String, win: LimitWindow)? {
        windows.reduce(nil) { best, w in best.map { rank($0.win) >= rank(w.win) } == true ? best : w }
    }
    func line(_ text: String, _ win: LimitWindow, hit: Bool) -> AccountLimit {
        let reset = resetShort(win.resetsAt, now: now)
        return AccountLimit(text: reset.isEmpty ? text : "\(text), resets in \(reset)", hit: hit)
    }
    if let longest = most(blockedUntil), blockedUntil(longest.win) > 0 {
        return line("\(longest.name.prefix(1).uppercased())\(longest.name.dropFirst()) limit hit", longest.win, hit: true)
    }
    guard let near = most({ $0.usedPercent.isFinite ? $0.usedPercent : 0 }),
          near.win.usedPercent >= usageNearLimit else { return nil }
    return line("\(Int(near.win.usedPercent.rounded()))% of \(near.name) limit", near.win, hit: false)
}

extension AppModel {
    /// The limit a menu names under one of `tool`'s accounts.
    func limit(of account: any UsageAccount, tool: String = "claude") -> AccountLimit? {
        guard account.signedIn else { return nil }
        return accountLimit(usage.snapshot?.entries[limitsKey(tool, account: account.id)],
                            now: Date().timeIntervalSince1970 * 1000)
    }
}
