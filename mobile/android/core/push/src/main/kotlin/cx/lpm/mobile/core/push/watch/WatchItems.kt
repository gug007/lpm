package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.model.AgentAskDetails
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchKind
import cx.lpm.mobile.core.watch.WatchQuestion

/**
 * Who needs you, as lpm Link on the watch lists it (iOS `WatchItems`): the notifications
 * on this phone that one of their buttons answers, each with every one of those buttons,
 * and the agents that wait without one ([watchItems]). Prompts and questions come before
 * finished turns, newest first within each. One that was answered or that the Mac
 * withdrew is gone from here too.
 */
internal object WatchItems {
    /** A notification still showing: its tag, its alert, when it came and its buttons. */
    data class Shown(
        val id: String,
        val alert: PushAlert,
        val date: Long,
        val buttons: List<WatchButton>,
        val demo: Boolean = false
    )

    fun items(shown: List<Shown>): List<WatchItem> =
        ordered(shown.filter { it.buttons.isNotEmpty() }.map(::item))

    fun ordered(items: List<WatchItem>): List<WatchItem> = items
        .sortedWith(compareByDescending<WatchItem> { it.kind.blocks }.thenByDescending { it.date })

    fun kind(alert: PushAlert): WatchKind = kind(
        permission = AgentAnswerAction.Allow in alert.actions,
        finished = AgentAnswerAction.Reply in alert.actions
    )

    fun kind(permission: Boolean, finished: Boolean): WatchKind = when {
        permission -> WatchKind.Permission
        finished -> WatchKind.Finished
        else -> WatchKind.Question
    }

    /**
     * The line of a permission prompt that is a command: Codex's `$ …`, or what follows
     * Claude's "Bash command" and its description.
     */
    fun code(details: List<String>): Int? {
        details.indexOfFirst { it.startsWith("$ ") }.takeIf { it >= 0 }?.let { return it }
        if (details.firstOrNull()?.endsWith(" command") != true) return null
        return AgentAskDetails.of(details).about.lastIndex.takeIf { it > 0 }
    }

    /** The question [alert] asks, as its buttons answer it. */
    fun asked(alert: PushAlert): WatchQuestion = WatchQuestion(alert.questionId, alert.ts)

    private fun item(shown: Shown): WatchItem {
        val alert = shown.alert
        val kind = kind(alert)
        val (headline, details) = words(alert, kind, shown.buttons.map { it.title }.toSet())
        return WatchItem(
            id = shown.id,
            kind = kind,
            title = alert.title,
            from = alert.terminal,
            headline = headline.ifEmpty { "Waiting for you" },
            details = details,
            code = if (kind == WatchKind.Permission) code(details) else null,
            date = shown.date,
            buttons = shown.buttons,
            demo = shown.demo,
            asked = if (kind == WatchKind.Finished) null else asked(alert)
        )
    }

    /**
     * The notification's words, taken apart as iOS takes its subtitle and body: the
     * question without "Claude — " before it, then the lines about it that aren't a
     * button's own name. A finished turn's line ends with its changes, and an
     * automation's question is its text.
     */
    private fun words(
        alert: PushAlert,
        kind: WatchKind,
        buttons: Set<String>
    ): Pair<String, List<String>> {
        val from = alert.terminal
        alert.ask?.let { return it.text.ifEmpty { unprefixed(alert.body, from) } to emptyList() }
        if (kind == WatchKind.Finished) {
            val parts = unprefixed(alert.body, from).split(" · ")
            return (alert.summary ?: parts.first()) to parts.drop(1)
        }
        val dialog = alert.dialog
        val choices = alert.choices
        val (subtitle, body) = when {
            dialog != null ->
                if (dialog.text.isEmpty()) {
                    null to dialog.headline(from)
                } else {
                    dialog.headline(from) to dialog.text
                }

            choices != null -> choices.headline(from) to choices.text

            alert.summary != null -> alert.body to alert.summary.orEmpty()

            else -> null to alert.body
        }
        if (subtitle == null) return unprefixed(body, from) to emptyList()
        val lines = body.split("\n").filter { it.isNotEmpty() && it !in buttons }
        return unprefixed(subtitle, from) to lines
    }

    private fun unprefixed(text: String, from: String): String =
        if (from.isEmpty()) text else text.removePrefix("$from — ")
}
