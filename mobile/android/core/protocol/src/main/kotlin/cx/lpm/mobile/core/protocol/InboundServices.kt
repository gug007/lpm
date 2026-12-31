package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.string

internal val serviceParsers = parsers {
    for (t in listOf("stopService", "stopRestarting")) {
        put(t) { o -> Inbound.ServiceOp(error = o.failure(NOT_CHANGED)) }
    }
    put("restartService") { o ->
        Inbound.RestartReply(o.string("name"), o.string("service"), o.failure(NOT_CHANGED))
    }
    put("start") { o -> Inbound.StartReply(o.string("name"), o.failure(NOT_STARTED)) }
    put("toggleService") { o ->
        Inbound.ToggleReply(o.string("name"), o.string("service"), o.failure(NOT_STARTED))
    }
}

private const val NOT_CHANGED = "Couldn't change the service."
private const val NOT_STARTED = "It didn't start."
