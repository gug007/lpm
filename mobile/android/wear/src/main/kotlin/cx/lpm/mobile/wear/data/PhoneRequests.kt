package cx.lpm.mobile.wear.data

import android.content.Context
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableStatusCodes
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchReply
import cx.lpm.mobile.core.watch.WatchRequest
import cx.lpm.mobile.core.watch.WatchWire
import cx.lpm.mobile.wear.R
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/**
 * lpm Link on the phone, as the watch reaches it over the Wearable Data Layer: each
 * request goes to the phone that has lpm Link and comes back as its reply, or as why it
 * couldn't, in a sentence for the user (iOS `PhoneLink.send`).
 */
@Singleton
class PhoneRequests @Inject constructor(@param:ApplicationContext private val context: Context) {
    private val capabilities by lazy { Wearable.getCapabilityClient(context) }
    private val messages by lazy { Wearable.getMessageClient(context) }

    suspend fun send(request: WatchRequest): WatchReply = try {
        val phone = capabilities
            .getCapability(WatchWire.PHONE_CAPABILITY, CapabilityClient.FILTER_REACHABLE)
            .await()
            .nodes
            .let { nodes -> nodes.firstOrNull { it.isNearby } ?: nodes.firstOrNull() }
        if (phone == null) {
            failed(whyNoPhone())
        } else {
            val reply = withTimeoutOrNull(timeoutMs(request)) {
                messages.sendRequest(phone.id, WatchWire.REQUEST_PATH, WatchWire.encode(request))
                    .await()
            }
            when (reply) {
                null -> failed(R.string.wear_phone_slow)
                else -> WatchWire.reply(reply) ?: failed(R.string.wear_update_phone)
            }
        }
    } catch (e: ApiException) {
        failed(
            when (e.statusCode) {
                WearableStatusCodes.TARGET_NODE_NOT_CONNECTED,
                WearableStatusCodes.INVALID_TARGET_NODE -> R.string.wear_phone_away

                CommonStatusCodes.TIMEOUT -> R.string.wear_phone_slow

                CommonStatusCodes.API_NOT_CONNECTED -> R.string.wear_no_phone

                else -> R.string.wear_phone_failed
            }
        )
    }

    /** The list the phone last left in the Data Layer, for a first launch. */
    suspend fun lastGlance(): WatchGlance? = try {
        val items = Wearable.getDataClient(context).dataItems.await()
        try {
            items.firstOrNull { it.uri.path == WatchWire.GLANCE_PATH }
                ?.data
                ?.let(WatchWire::glance)
        } finally {
            items.release()
        }
    } catch (e: ApiException) {
        null
    }

    /** A phone in reach without lpm Link, or no phone in reach at all. */
    private suspend fun whyNoPhone(): Int {
        val connected = Wearable.getNodeClient(context).connectedNodes.await()
        return if (connected.isEmpty()) R.string.wear_phone_away else R.string.wear_install_phone
    }

    private fun failed(message: Int) = WatchReply.failed(context.getString(message))

    /** Past what the phone itself waits for the Mac, so its own reason comes back first. */
    private fun timeoutMs(request: WatchRequest): Long = when (request) {
        WatchRequest.Items, is WatchRequest.TalkPick -> 20_000L
        is WatchRequest.Answer -> 45_000L
        is WatchRequest.TalkPlan -> 135_000L
        is WatchRequest.TalkRun -> 45_000L
    }
}
