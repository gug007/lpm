package cx.lpm.mobile.core.demo

import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale

/*
 * The limit bar's ways on without another account (iOS `DemoLimitWays`): Switch to another
 * model, and Continue at the reset with its Cancel (`queuedRemove`), as a Mac takes them.
 */

internal fun DemoServer.registerLimitWaysHandlers() {
    register("continueWithModel") { o ->
        val tab = limitWay(o, needs = "switchTo") ?: return@register
        tab.limitStop = null
        push(world.terminalsPayload(tab.project))
        demoType(tab.id, "continue")
    }
    register("continueAtReset") { o ->
        val tab = limitWay(o, needs = "continueAt") ?: return@register
        val stop = tab.limitStop.orEmpty()
        if (stop["continues"] != null) return@register
        val continues = mapOf("id" to "demo-continue-${tab.id}", "at" to stop["continueAt"])
        tab.limitStop = stop + ("continues" to continues)
        push(world.terminalsPayload(tab.project))
    }
}

/** Takes back a continue set for the reset; any other id is a queued prompt's. */
internal fun DemoServer.dropContinue(continueId: String) {
    val tab = world.terminals.values.flatten().firstOrNull {
        (it.limitStop?.get("continues") as? Map<*, *>)?.get("id") == continueId
    } ?: return
    tab.limitStop = tab.limitStop?.minus("continues")
    push(world.terminalsPayload(tab.project))
}

private const val LIMIT_OVER = "That limit is over. Send a message to go on."

/** Answers [o] and gives its terminal, or refuses one whose stop has no [needs]. */
private fun DemoServer.limitWay(o: Dict, needs: String): DemoWorld.Terminal? {
    val id = o.string("id").orEmpty()
    val reply = mapOf("t" to o["t"], "project" to o.string("project").orEmpty(), "id" to id)
    val tab = demoTerminal(id)?.takeIf { it.limitStop?.get(needs) != null }
    if (tab == null) {
        push(reply + mapOf("ok" to false, "error" to LIMIT_OVER))
    } else {
        push(reply + ("ok" to true))
    }
    return tab
}

/**
 * A second design-system tab, on Work, which ran out of Opus for the week and still has its
 * other models.
 */
internal fun DemoWorld.seedModelStop(nowMs: Long) {
    val minute = 60_000L
    val id = "demo-design-system-claude-2"
    val prompt = "Add dark theme tokens to the palette"
    val said = "The neutral scale has its dark values. The accents come next."
    val stoppedAt = nowMs - 24 * minute
    val resetsAt = nowMs / 1000 + 86 * 3600
    val resets = Instant.ofEpochSecond(resetsAt).atZone(clock.zone)
    val says = DateTimeFormatter.ofPattern("MMM d, h:mm", Locale.US).format(resets) +
        if (resets.hour < 12) "am" else "pm"
    terminals.getOrPut("design-system") { mutableListOf() } += DemoWorld.Terminal(
        id = id,
        label = "Dark theme tokens",
        project = "design-system",
        cli = "claude",
        buffer = "\u001B[1m>\u001B[0m $prompt\r\n\r\n" +
            "\u001B[38;5;153m⏺\u001B[0m $said\r\n\r\n\u001B[1m>\u001B[0m ",
        scriptStarted = true,
        scriptFinished = true,
        claudeAccount = "work",
        limitStop = mapOf(
            "kind" to "model",
            "account" to "work",
            "accountLabel" to "Work",
            "model" to "Opus",
            "resetsAt" to resetsAt,
            "switchTo" to mapOf("model" to "sonnet", "label" to "Sonnet")
        )
    )
    conversations[id] = mutableListOf(
        mapOf(
            "id" to "$id/0",
            "kind" to "prompt",
            "text" to prompt,
            "at" to stoppedAt - 4 * minute
        ),
        mapOf("id" to "$id/1", "kind" to "text", "text" to said, "at" to stoppedAt - 30_000),
        mapOf(
            "id" to "$id/2",
            "kind" to "notice",
            "notice" to "error",
            "text" to "You've hit your weekly Opus limit · resets $says",
            "at" to stoppedAt
        )
    )
}
