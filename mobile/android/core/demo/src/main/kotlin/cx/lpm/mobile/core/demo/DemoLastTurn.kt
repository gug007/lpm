package cx.lpm.mobile.core.demo

private val turnStart = "a".repeat(40)
private val turnEnd = "b".repeat(40)
private val turnFiles =
    listOf("components/CheckoutForm.tsx" to "modified", "lib/payments.ts" to "added")

/**
 * Demo answers for the Last Turn review (iOS `DemoLastTurn`): Claude's last turn in
 * storefront, which changed two of the files that aren't committed.
 */
internal fun DemoServer.registerLastTurnHandlers() {
    register("gitTurnFiles") { o ->
        val project = o.string("project") ?: return@register
        val turn = if (project == "storefront") {
            mapOf(
                "base" to turnStart,
                "head" to turnEnd,
                "at" to nowMillis() - 12 * 60_000,
                "agent" to "claude",
                "running" to false,
                "files" to turnFiles.map { (path, status) ->
                    mapOf("path" to path, "status" to status, "staged" to false)
                }
            )
        } else {
            null
        }
        pushAfter(
            0.3,
            mapOf("t" to "gitTurnFiles", "project" to project, "ok" to true, "turn" to turn)
        )
    }
    register("gitTurnDiffs") { o ->
        val project = o.string("project") ?: return@register
        val entries = o.strings("paths").orEmpty().map { path ->
            if (turnFiles.none { it.first == path }) {
                mapOf("path" to path, "error" to "The turn didn't change $path.")
            } else {
                mapOf(
                    "path" to path,
                    "diff" to demoCannedDiffs[path].orEmpty(),
                    "binary" to false,
                    "truncated" to false
                )
            }
        }
        pushAfter(
            0.2,
            mapOf(
                "t" to "gitTurnDiffs",
                "project" to project,
                "ok" to true,
                "base" to o.string("base").orEmpty(),
                "head" to o.string("head").orEmpty(),
                "files" to entries
            )
        )
    }
}
