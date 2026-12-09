package cx.lpm.mobile.wear.written

import android.app.Activity
import android.app.RemoteInput
import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import androidx.wear.input.RemoteInputIntentHelper
import cx.lpm.mobile.wear.R

/**
 * The words field: a tap opens Wear OS's input, where the words are said, scribbled or
 * typed (the field iOS's watch app dictates into), and `onWords` gets them.
 */
@Composable
fun WordsButton(
    placeholder: String,
    onWords: (String) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val words by rememberUpdatedState(onWords)
    val input = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode != Activity.RESULT_OK) return@rememberLauncherForActivityResult
        val data = result.data ?: return@rememberLauncherForActivityResult
        RemoteInput.getResultsFromIntent(data)?.getCharSequence(WORDS)?.toString()?.let(words)
    }
    FilledTonalButton(
        onClick = { input.launch(wordsIntent(placeholder)) },
        modifier = modifier.fillMaxWidth(),
        enabled = enabled
    ) {
        Text(
            placeholder,
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.width(4.dp))
        Icon(
            painterResource(R.drawable.ic_mic),
            contentDescription = null,
            modifier = Modifier.size(18.dp)
        )
    }
}

private const val WORDS = "words"

private fun wordsIntent(label: String): Intent {
    val intent = RemoteInputIntentHelper.createActionRemoteInputIntent()
    RemoteInputIntentHelper.putRemoteInputsExtra(
        intent,
        listOf(RemoteInput.Builder(WORDS).setLabel(label).build())
    )
    return intent
}
