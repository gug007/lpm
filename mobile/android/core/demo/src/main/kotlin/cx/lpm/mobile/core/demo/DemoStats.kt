package cx.lpm.mobile.core.demo

/** Demo handlers for the agent-usage Stats screen. */
internal fun DemoServer.registerStatsHandlers() {
    // Demo Mode has no Mac to synthesize on. Answer with a clear error rather than
    // leaving the reader spinning forever.
    register("ttsSpeak") { o ->
        val reqId = o.string("reqId") ?: ""
        pushAfter(0.4) {
            mapOf(
                "t" to "ttsSpeak",
                "reqId" to reqId,
                "ok" to false,
                "error" to "Reading aloud on the Mac isn't available in the demo. " +
                    "Switch the engine to This iPhone."
            )
        }
    }

    register("stats") { o ->
        val days = o["days"].numberValue()?.toInt() ?: 30
        pushAfter(0.6) { statsPayload(days) }
    }
}
