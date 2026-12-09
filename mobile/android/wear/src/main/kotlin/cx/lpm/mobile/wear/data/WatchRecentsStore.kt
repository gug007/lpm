package cx.lpm.mobile.wear.data

import android.content.Context
import androidx.core.content.edit
import cx.lpm.mobile.core.watch.TalkRecent
import cx.lpm.mobile.core.watch.WatchKind
import cx.lpm.mobile.core.watch.WatchRecents
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

/** What was said on this watch lately, kept for next time ([WatchRecents]). */
@Singleton
class WatchRecentsStore @Inject constructor(@ApplicationContext context: Context) {
    private val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val words = ListSerializer(String.serializer())
    private val talkList = ListSerializer(TalkRecent.serializer())

    fun answers(kind: WatchKind): List<String> =
        WatchRecents.key(kind)?.let { read(it, words) }.orEmpty()

    fun noteAnswer(words: String, kind: WatchKind) {
        val key = WatchRecents.key(kind) ?: return
        write(key, this.words, WatchRecents.noted(words, answers(kind)))
    }

    val talks: List<TalkRecent> get() = read(WatchRecents.TALK_KEY, talkList).orEmpty()

    fun noteTalk(text: String, icon: String) {
        val kept = WatchRecents.noted(TalkRecent(text, icon), talks) { a, b -> a.text == b.text }
        write(WatchRecents.TALK_KEY, talkList, kept)
    }

    private fun <T> read(key: String, serializer: KSerializer<List<T>>): List<T>? {
        val saved = prefs.getString(key, null) ?: return null
        return try {
            Json.decodeFromString(serializer, saved)
        } catch (e: SerializationException) {
            null
        }
    }

    private fun <T> write(key: String, serializer: KSerializer<List<T>>, value: List<T>) {
        prefs.edit { putString(key, Json.encodeToString(serializer, value)) }
    }

    private companion object {
        const val FILE = "recents"
    }
}
