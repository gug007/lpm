package cx.lpm.mobile.core.push

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import cx.lpm.mobile.core.data.outbox.KeptPromptsSender
import cx.lpm.mobile.core.data.outbox.PromptOutbox
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Tries the Macs of the prompts still waiting while the app is closed, then again later. */
class KeptPromptsWorker(context: Context, params: WorkerParameters) :
    CoroutineWorker(context, params) {
    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface Entry {
        fun sender(): KeptPromptsSender
        fun outbox(): PromptOutbox
        fun notices(): KeptPromptNotices
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.Main) {
        val entry = EntryPointAccessors.fromApplication<Entry>(applicationContext)
        entry.sender().sendWaiting(entry.notices()::show)
        if (entry.outbox().waiting.isEmpty()) Result.success() else Result.retry()
    }
}

/** Has [KeptPromptsWorker] run once there's a network, while there's a prompt to send. */
@Singleton
class KeptPromptsSchedule @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val outbox: PromptOutbox
) {
    fun update() {
        val work = WorkManager.getInstance(context)
        if (outbox.waiting.isEmpty()) {
            work.cancelUniqueWork(NAME)
            return
        }
        val request = OneTimeWorkRequestBuilder<KeptPromptsWorker>()
            .setConstraints(
                Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            )
            .setInitialDelay(FIRST_MINUTES, TimeUnit.MINUTES)
            .setBackoffCriteria(BackoffPolicy.LINEAR, AGAIN_MINUTES, TimeUnit.MINUTES)
            .build()
        work.enqueueUniqueWork(NAME, ExistingWorkPolicy.REPLACE, request)
    }

    private companion object {
        const val NAME = "kept-prompts"
        const val FIRST_MINUTES = 1L
        const val AGAIN_MINUTES = 15L
    }
}
