package cx.lpm.mobile.wear.data

import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.WearableListenerService
import cx.lpm.mobile.core.watch.WatchWire
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

/**
 * Takes the lists the phone leaves in the Data Layer, whether or not lpm Link is open,
 * for the tile and complication and for when it next opens (iOS
 * `didReceiveApplicationContext`). A list asked for while a request is on its way
 * comes with that request's reply instead.
 */
@AndroidEntryPoint
class GlanceListenerService : WearableListenerService() {
    @Inject
    lateinit var phone: PhoneLink

    override fun onDataChanged(events: DataEventBuffer) {
        events.filter { it.type == DataEvent.TYPE_CHANGED }
            .filter { it.dataItem.uri.path == WatchWire.GLANCE_PATH }
            .mapNotNull { it.dataItem.data?.let(WatchWire::glance) }
            .lastOrNull()
            ?.let(phone::received)
    }
}
