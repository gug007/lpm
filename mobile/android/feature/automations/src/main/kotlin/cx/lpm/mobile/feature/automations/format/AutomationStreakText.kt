package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationStreak
import cx.lpm.mobile.core.model.AutomationStreak.Worked

val AutomationStreak.label: String get() = "Failed $count times in a row"

/** "Last worked yesterday 09:00", in place of how the newest failure went. */
fun AutomationStreak.workedText(now: AutomationClock): String? = when (val worked = worked) {
    Worked.Unknown -> null
    Worked.Never -> "Has never worked"
    is Worked.At -> "Last worked ${now.dayWord(worked.at)} ${now.time(worked.at)}"
}
