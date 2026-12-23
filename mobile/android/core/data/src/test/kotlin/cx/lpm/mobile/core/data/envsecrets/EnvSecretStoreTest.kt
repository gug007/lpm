package cx.lpm.mobile.core.data.envsecrets

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class EnvSecretStoreTest {
    private val stripe = "op://Dev/Stripe/secret key"

    private fun TestScope.connected(
        features: List<String> = listOf(LpmClient.ENV_SECRETS_FEATURE)
    ) = SessionHarness(this).let { h ->
        val socket = h.connectReady(features)
        h.session.store<EnvSecretStore>() to socket
    }

    @Test
    fun `a look sends only the references and never asks 1Password`() = runTest {
        val (store, socket) = connected()
        launch { store.look("shop", listOf("3000", stripe)) }
        testScheduler.runCurrent()
        val sent = socket.sentOf("envSecrets").single()
        assertEquals("""["$stripe"]""", sent["values"].toString())
        assertEquals(JsonPrimitive(false), sent["ask"])
        socket.receive(
            """{"t":"envSecrets","reqId":"${sent.string("reqId")}","ok":true,""" +
                """"stores":{"keychain":"linux","onePassword":false},""" +
                """"states":{"$stripe":{"state":"unknown","message":""}}}"""
        )
        testScheduler.runCurrent()
        assertEquals("linux", store.state.value.stores.keychain)
        assertEquals("unknown", store.state.value.states[stripe]?.state)
    }

    @Test
    fun `a check that fails says why on the reference`() = runTest {
        val (store, socket) = connected()
        launch { store.check("shop", stripe) }
        testScheduler.runCurrent()
        assertTrue(stripe in store.state.value.checking)
        val sent = socket.sentOf("envSecrets").single()
        assertEquals(JsonPrimitive(true), sent["ask"])
        socket.receive(
            """{"t":"envSecrets","reqId":"${sent.string("reqId")}","ok":false,"error":"No."}"""
        )
        testScheduler.runCurrent()
        assertTrue(store.state.value.checking.isEmpty())
        assertEquals("No.", store.state.value.states[stripe]?.message)
    }

    @Test
    fun `a kept secret is found, and a refused one says why`() = runTest {
        val (store, socket) = connected()
        val kept = async { store.save("shop", "keychain://shop/KEY", "s3cret") }
        testScheduler.runCurrent()
        val first = socket.sentOf("envSecretSave").single()
        assertEquals("s3cret", first.string("secret"))
        socket.receive(
            """{"t":"envSecretSave","reqId":"${first.string("reqId")}","ok":true,""" +
                """"reference":"keychain://shop/KEY"}"""
        )
        assertNull(kept.await())
        assertTrue(store.state.value.states["keychain://shop/KEY"]?.isFound == true)

        val refused = async { store.save("shop", "keychain://shop/OTHER", "x") }
        testScheduler.runCurrent()
        val second = socket.sentOf("envSecretSave").last()
        socket.receive(
            """{"t":"envSecretSave","reqId":"${second.string("reqId")}","ok":false,""" +
                """"error":"Locked."}"""
        )
        assertEquals("Locked.", refused.await())
    }

    @Test
    fun `an older Mac is never asked`() = runTest {
        val (store, socket) = connected(emptyList())
        assertFalse(store.available)
        store.look("shop", listOf(stripe))
        assertTrue(socket.sentOf("envSecrets").isEmpty())
    }
}
