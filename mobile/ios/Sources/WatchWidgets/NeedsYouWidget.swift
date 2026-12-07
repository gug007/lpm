import SwiftUI
import WidgetKit

/// "2 need you" on the watch face and in the Smart Stack, with the first of
/// them. It shows the last list the Watch app saved; a tap opens that list.
@main
struct NeedsYouWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WatchGlance.widgetKind, provider: NeedsYouProvider()) { entry in
            NeedsYouWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Needs you")
        .description("The agents and automations waiting on your answer.")
        .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryInline, .accessoryRectangular])
    }
}
