package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.Shimmer
import cx.lpm.mobile.core.designsystem.component.SkeletonBar
import cx.lpm.mobile.feature.usage.ui.groupedCard

/** Gray stand-ins for the tiles and two charts while the first load runs. */
@Composable
internal fun StatsLoadingSkeleton(modifier: Modifier = Modifier) {
    Column(
        modifier.clearAndSetSemantics {},
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(2) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    repeat(2) { SkeletonTile(Modifier.weight(1f)) }
                }
            }
        }
        listOf(180.dp, 150.dp).forEach { height ->
            Shimmer {
                Spacer(
                    Modifier
                        .fillMaxWidth()
                        .height(height)
                        .groupedCard()
                )
            }
        }
    }
}

@Composable
private fun SkeletonTile(modifier: Modifier = Modifier) {
    Shimmer(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .groupedCard(radius = 16.dp)
                .padding(14.dp)
                .heightIn(min = 84.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            SkeletonBar(width = 70.dp, height = 10.dp)
            SkeletonBar(width = 96.dp, height = 22.dp)
            SkeletonBar(width = 120.dp, height = 9.dp)
        }
    }
}
