package cx.lpm.mobile.feature.widgets

import android.content.Intent
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/** An option pressed on the Agents widget, carried to the receiver or activity that sends it. */
object WidgetAnswerExtra {
    private const val KEY = "widgetAnswer"

    fun put(intent: Intent, answer: AgentWidgetAnswer): Intent =
        intent.putExtra(KEY, Json.encodeToString(AgentWidgetAnswer.serializer(), answer))

    fun from(intent: Intent): AgentWidgetAnswer? {
        val text = intent.getStringExtra(KEY) ?: return null
        return try {
            Json.decodeFromString(AgentWidgetAnswer.serializer(), text)
        } catch (e: SerializationException) {
            null
        }
    }
}
