package cx.lpm.mobile.wear.working

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.wear.ui.rememberNow

/** The agents at work, as the phone last left them with the watch. */
@Composable
fun WorkingRoute(modifier: Modifier = Modifier, viewModel: WorkingViewModel = hiltViewModel()) {
    val working by viewModel.working.collectAsStateWithLifecycle()
    val now = rememberNow()
    WorkingScreen(working?.at(now), now, modifier)
}
