package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchAnswer
import cx.lpm.mobile.wear.ui.edgeScaled

/** What the Mac answered a question with (iOS `TalkAnswerCard`): a sentence and the lines under it. */
fun TransformingLazyColumnScope.talkAnswerCard(answer: WatchAnswer) {
    item {
        Text(
            answer.title,
            modifier = Modifier.fillMaxWidth().edgeScaled(this),
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )
    }
    items(answer.lines) { line ->
        Text(
            line,
            modifier = Modifier.fillMaxWidth().edgeScaled(this),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center
        )
    }
}
