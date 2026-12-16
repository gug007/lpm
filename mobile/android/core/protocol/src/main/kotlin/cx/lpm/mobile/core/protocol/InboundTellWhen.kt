package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TellWhenNews
import cx.lpm.mobile.core.model.TellWhenWait
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects

/** What runs in a terminal this phone has open; null when nothing does. */
data class TerminalRunFrame(val terminal: String, val run: TerminalRun?) : Inbound

/** Everything the Mac will tell this phone the end of. */
data class TellWhenList(val waits: List<TellWhenWait>) : Inbound

/** The Mac's answer to asking it to tell. */
data class TellWhenAnswer(
    val id: String,
    /** How it went, when it was over by the time the tap arrived. */
    val over: String?,
    val error: String?
) : Inbound

/** One of them is over. */
data class TellWhenDone(val news: TellWhenNews) : Inbound

internal val tellWhenParsers = parsers {
    put("terminalRun") { o ->
        TerminalRunFrame(o.str("id"), o.obj("run")?.let(TerminalRun::parse))
    }
    put("tellWhens") { o ->
        TellWhenList(o.objects("waits").orEmpty().mapNotNull(TellWhenWait::parse))
    }
    put("tellWhen") { o ->
        TellWhenAnswer(
            id = TellWhenWait.id(o).orEmpty(),
            over = if (o.ok && o.bool("over") == true) o.str("body") else null,
            error = o.failure("The Mac couldn't do that.")
        )
    }
    put("tellWhenDone") { o -> TellWhenDone(TellWhenNews.parse(o)) }
}
