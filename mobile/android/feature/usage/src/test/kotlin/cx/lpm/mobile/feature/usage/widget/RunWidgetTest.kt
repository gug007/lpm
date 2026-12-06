package cx.lpm.mobile.feature.usage.widget

import androidx.glance.appwidget.testing.unit.GlanceAppWidgetUnitTest
import androidx.glance.appwidget.testing.unit.runGlanceAppWidgetUnitTest
import kotlin.time.Duration.Companion.minutes

// Glance's own limit is 2 seconds, which loading its classes for the first test can
// outlast on a busy machine.
internal fun runWidgetTest(test: GlanceAppWidgetUnitTest.() -> Unit) =
    runGlanceAppWidgetUnitTest(timeout = 1.minutes, test)
