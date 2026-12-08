import Foundation

// Screenshot builds only: launched with LPM_SHOT_ROUTE, the Watch app opens on
// Claude's permission prompt instead of asking an iPhone for its list.
enum ShotWatch {
    static let path: [WatchItem] = ProcessInfo.processInfo.environment["LPM_SHOT_ROUTE"] == nil ? [] : [
        WatchItem(id: "shot", kind: .permission, title: "storefront", from: "Claude",
                  headline: "Do you want to proceed?", details: ["npm test"], code: 0, date: .now,
                  buttons: [
                      WatchButton(id: "allow", title: "Allow", written: false, destructive: false, placeholder: ""),
                      WatchButton(id: "deny", title: "Deny", written: false, destructive: true, placeholder: ""),
                  ]),
    ]
}
