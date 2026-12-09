package cx.lpm.mobile.core.push.watch

import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.TaskCompletionSource
import com.google.android.gms.wearable.WearableListenerService
import cx.lpm.mobile.core.watch.WatchWire
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

/** Where lpm Link on the watch reaches the phone: each request, answered by [WatchLink]. */
@AndroidEntryPoint
class WatchListenerService : WearableListenerService() {
    @Inject
    lateinit var link: WatchLink

    override fun onRequest(nodeId: String, path: String, request: ByteArray): Task<ByteArray>? {
        if (path != WatchWire.REQUEST_PATH) return null
        val reply = TaskCompletionSource<ByteArray>()
        link.respond(request, reply::setResult)
        return reply.task
    }
}
