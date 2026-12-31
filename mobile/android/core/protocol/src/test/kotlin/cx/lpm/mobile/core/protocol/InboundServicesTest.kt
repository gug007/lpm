package cx.lpm.mobile.core.protocol

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class InboundServicesTest {
    @Test
    fun aRefusedStartSaysWhyAndForWhat() {
        val toggled = decode<Inbound.ToggleReply>(
            """{ "t": "toggleService", "ok": false, "error": "worker needs KEY.",
                 "name": "api", "service": "worker" }"""
        )
        assertEquals(Inbound.ToggleReply("api", "worker", "worker needs KEY."), toggled)
        assertEquals(
            Inbound.ToggleReply(null, null, null),
            decode<Inbound.ToggleReply>("""{ "t": "toggleService", "ok": true }""")
        )
        assertEquals(
            Inbound.StartReply("api", "port 3000 is taken"),
            decode<Inbound.StartReply>(
                """{ "t": "start", "ok": false, "error": "port 3000 is taken", "name": "api" }"""
            )
        )
        assertNull(decode<Inbound.StartReply>("""{ "t": "start", "ok": true }""").error)
    }

    @Test
    fun restartAndStopRepliesCarryOnlyAFailure() {
        assertEquals(
            Inbound.RestartReply("api", "web", null),
            decode<Inbound.RestartReply>(
                """{ "t": "restartService", "ok": true, "name": "api", "service": "web" }"""
            )
        )
        assertEquals(
            "web isn't declared",
            decode<Inbound.ServiceOp>(
                """{ "t": "stopService", "ok": false, "error": "web isn't declared" }"""
            ).error
        )
        assertEquals(
            "Couldn't change the service.",
            decode<Inbound.RestartReply>("""{ "t": "restartService" }""").error
        )
    }
}
