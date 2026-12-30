package cx.lpm.mobile.feature.automations.format

/** "On hold since yesterday", "since 10:32", "since Monday", "since Dec 3". */
fun automationHoldSince(since: Long?, clock: AutomationClock): String {
    if (since == null) return "On hold"
    val today = clock.now.atZone(clock.zone).toLocalDate().atStartOfDay(clock.zone).toEpochSecond()
    return "On hold since ${if (since >= today) clock.time(since) else clock.dayWord(since)}"
}

/** What lets a held automation run again; [removing] once its copy is on its way out. */
fun automationHoldText(copy: String, removing: Boolean): String = if (removing) {
    "It runs again once $copy, the last run's copy, is gone."
} else {
    "It runs again once you remove $copy, the last run's copy."
}
