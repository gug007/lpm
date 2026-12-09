package cx.lpm.mobile.core.watch

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/**
 * How the phone and the watch reach each other over the Wearable Data Layer: each
 * request is one `MessageClient.sendRequest` to the phone, answered with its reply, and
 * the phone leaves the current list as a data item at [GLANCE_PATH] for the watch to
 * find when it wakes. Both apps declare their capability, so each finds the other.
 */
object WatchWire {
    const val REQUEST_PATH = "/lpm/request"
    const val GLANCE_PATH = "/lpm/glance"

    /** The phone's lpm Link, which the watch sends its requests to. */
    const val PHONE_CAPABILITY = "lpm_link_phone"

    /** lpm Link on a watch, which the phone leaves its list for. */
    const val WATCH_CAPABILITY = "lpm_link_watch"

    private val json = Json {
        ignoreUnknownKeys = true
        classDiscriminator = "t"
    }

    fun encode(request: WatchRequest): ByteArray =
        json.encodeToString(WatchRequest.serializer(), request).encodeToByteArray()

    fun request(bytes: ByteArray): WatchRequest? =
        decode { json.decodeFromString(WatchRequest.serializer(), bytes.decodeToString()) }

    fun encode(reply: WatchReply): ByteArray =
        json.encodeToString(WatchReply.serializer(), reply).encodeToByteArray()

    fun reply(bytes: ByteArray): WatchReply? =
        decode { json.decodeFromString(WatchReply.serializer(), bytes.decodeToString()) }

    fun encode(glance: WatchGlance): ByteArray =
        json.encodeToString(WatchGlance.serializer(), glance).encodeToByteArray()

    fun glance(bytes: ByteArray): WatchGlance? =
        decode { json.decodeFromString(WatchGlance.serializer(), bytes.decodeToString()) }

    private inline fun <T> decode(read: () -> T): T? = try {
        read()
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }
}
