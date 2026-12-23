import ActivityKit
import Foundation

private typealias AgentActivity = ActivityKit.Activity<AgentActivityAttributes>

/// Each Mac's agents on the Lock Screen and in the Dynamic Island while any is at
/// work. The app starts the Live Activity and keeps it current while it shows that
/// Mac; once the app leaves the screen the Mac updates it by push, through the
/// activity's own token, which `onToken` hands over for registering. A Mac can
/// also start one itself, through the push-to-start token `onStartToken` hands
/// over, when an agent sets to work there while the app is closed: the system
/// wakes the app for that activity's token.
@MainActor
final class LiveActivityController {
    /// How long the last reading stays up once nothing is at work — when it still
    /// lists an agent; with none left it goes at once.
    private static let linger: TimeInterval = 15 * 60
    /// How long a reading counts as current with nothing newer, as on the Mac's updates.
    private static let fresh: TimeInterval = 10 * 60

    var onToken: ((_ serverId: String, _ token: String) -> Void)?
    var onStartToken: (() -> Void)?
    var onDismissed: ((_ serverId: String) -> Void)?

    private var shown: [String: LiveSnapshot] = [:]
    private(set) var tokens: [String: String] = [:]
    /// What a Mac starts this phone's Live Activity with; nil before iOS 17.2.
    private(set) var startToken: String?
    private var watching: Set<String> = []

    init() {
        AgentActivity.activities.forEach(watch)
        Task { [weak self] in
            for await activity in AgentActivity.activityUpdates {
                await self?.adopt(activity)
            }
        }
        if #available(iOS 17.2, *) {
            startToken = AgentActivity.pushToStartToken.map(Self.hex)
            Task { [weak self] in
                for await data in AgentActivity.pushToStartTokenUpdates {
                    let hex = Self.hex(data)
                    guard hex != self?.startToken else { continue }
                    self?.startToken = hex
                    self?.onStartToken?()
                }
            }
        }
    }

    private static func hex(_ data: Data) -> String {
        data.map { String(format: "%02x", $0) }.joined()
    }

    /// Show the live Mac's reading: start an activity once something is at work,
    /// update it as that changes, end it when nothing is left. `leaving` stamps an
    /// unchanged one again as the app leaves the screen, for the Mac to keep current
    /// from there. A Mac that doesn't refresh its updates leaves it current for good.
    func show(_ snapshot: LiveSnapshot, serverId: String, macName: String, refreshes: Bool,
              leaving: Bool = false) async {
        let current = activity(for: serverId)
        let now = Date()
        guard snapshot != shown[serverId] || current == nil || (leaving && snapshot.live),
              let blob = snapshot.sealed(readAt: now) else { return }
        let content = ActivityContent(state: AgentActivityAttributes.ContentState(blob: blob),
                                      staleDate: refreshes && snapshot.live ? now + Self.fresh : nil)
        if let current {
            if snapshot.live {
                await current.update(content)
            } else if snapshot.agents.isEmpty {
                await current.end(content, dismissalPolicy: .immediate)
            } else {
                await current.end(content, dismissalPolicy: .after(Date().addingTimeInterval(Self.linger)))
            }
        } else if snapshot.live, ActivityAuthorizationInfo().areActivitiesEnabled {
            await dismissEnded(serverId)
            let attributes = AgentActivityAttributes(serverId: serverId, macName: macName)
            guard let started = try? AgentActivity.request(attributes: attributes, content: content,
                                                           pushType: .token) else { return }
            watch(started)
        }
        shown[serverId] = snapshot
    }

    /// The last push each Mac sent its Live Activity, an ended one included. One the app
    /// wrote itself isn't among them: the app knew as much then.
    nonisolated static func pushed() -> [String: LiveSnapshot] {
        var last: [String: LiveSnapshot] = [:]
        for activity in AgentActivity.activities {
            guard let snapshot = LiveSnapshot.open(blob: activity.content.state.blob), let ts = snapshot.ts,
                  ts > last[activity.attributes.serverId]?.ts ?? 0 else { continue }
            last[activity.attributes.serverId] = snapshot
        }
        return last
    }

    /// Live Activities were turned off: take every one down now.
    func endAll() async {
        for activity in AgentActivity.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        shown = [:]
        tokens = [:]
    }

    /// The Mac's last reading, still up after it ended: the new activity replaces it,
    /// so the Lock Screen never shows the same Mac twice.
    private func dismissEnded(_ serverId: String) async {
        for activity in AgentActivity.activities
        where activity.attributes.serverId == serverId && !activity.activityState.isUp {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }

    /// A Live Activity just begun, by the app or by its Mac's push. It stands for
    /// its Mac: one still up from before, as when the app started its own while the
    /// Mac's start was on its way, goes.
    private func adopt(_ activity: AgentActivity) async {
        guard activity.activityState == .active else { return }
        for other in AgentActivity.activities
        where other.id != activity.id && other.attributes.serverId == activity.attributes.serverId {
            await other.end(nil, dismissalPolicy: .immediate)
        }
        watch(activity)
    }

    private func activity(for serverId: String) -> AgentActivity? {
        AgentActivity.activities.first {
            $0.attributes.serverId == serverId && $0.activityState.isUp
        }
    }

    private func watch(_ activity: AgentActivity) {
        guard watching.insert(activity.id).inserted else { return }
        let serverId = activity.attributes.serverId
        Task { [weak self] in
            for await data in activity.pushTokenUpdates {
                let hex = Self.hex(data)
                self?.tokens[serverId] = hex
                self?.onToken?(serverId, hex)
            }
        }
        Task { [weak self] in
            for await state in activity.activityStateUpdates where !state.isUp {
                self?.watching.remove(activity.id)
                self?.shown[serverId] = nil
                if self?.activity(for: serverId) == nil { self?.tokens[serverId] = nil }
                if state == .dismissed { self?.onDismissed?(serverId) }
                return
            }
        }
    }
}

private extension ActivityState {
    /// An out-of-date one is still up, and current again with the next update.
    var isUp: Bool { self == .active || self == .stale }
}
