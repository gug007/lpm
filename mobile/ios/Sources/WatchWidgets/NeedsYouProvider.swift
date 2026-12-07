import WidgetKit

struct NeedsYouEntry: TimelineEntry {
    let date: Date
    let glance: WatchGlance?
    /// The list is old enough that it may have moved on: the Watch hears of a
    /// change only when lpm Link runs on it or on the iPhone.
    let stale: Bool

    /// The Smart Stack brings it up while a prompt or question waits.
    var relevance: TimelineEntryRelevance? {
        TimelineEntryRelevance(score: stale ? 0 : Float(glance?.blocking ?? 0))
    }
}

/// The saved list, and the same list marked as old once it has gone a while
/// without news. The Watch app asks for a new timeline whenever it hears of the list.
struct NeedsYouProvider: TimelineProvider {
    func placeholder(in context: Context) -> NeedsYouEntry {
        NeedsYouEntry(date: .now, glance: nil, stale: false)
    }

    func getSnapshot(in context: Context, completion: @escaping (NeedsYouEntry) -> Void) {
        completion(Self.entries(WatchGlance.load(), now: .now)[0])
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NeedsYouEntry>) -> Void) {
        completion(Timeline(entries: Self.entries(WatchGlance.load(), now: .now), policy: .never))
    }

    static func entries(_ glance: WatchGlance?, now: Date) -> [NeedsYouEntry] {
        guard let glance else { return [NeedsYouEntry(date: now, glance: nil, stale: false)] }
        let staleAt = glance.updated.addingTimeInterval(WatchGlance.freshFor)
        guard staleAt > now else { return [NeedsYouEntry(date: now, glance: glance, stale: true)] }
        return [NeedsYouEntry(date: now, glance: glance, stale: false),
                NeedsYouEntry(date: staleAt, glance: glance, stale: true)]
    }
}
