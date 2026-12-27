package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Who a typed port already belongs to. The cases are the desktop's (`portClaims.test.ts`). */
class PortClaimTest {
    private val projects = Json.parseToJsonElement(
        """[{"name":"shop","label":"Storefront",
              "allServices":[{"name":"web","port":3000},{"name":"api","port":4000}],
              "actions":[{"name":"docs","port":[3001]}]},
            {"name":"shop-copy","parentName":"shop","portOffset":100,
              "allServices":[{"name":"web","port":3100,"configPort":3000},
                             {"name":"api","port":4100,"configPort":4000}]},
            {"name":"blog","label":"Blog",
              "allServices":[{"name":"site","port":5000},{"name":"admin","port":5101}]},
            {"name":"box","isRemote":true,"allServices":[{"name":"job","port":6000}]}]"""
    ).jsonArray.map { Project.parse(it.jsonObject) }

    private fun claim(port: Int, name: String, editing: String = "", saved: Int = 0): PortClaim? {
        val project = projects.first { it.name == name }
        val others = project.allServices.filter { it.name != editing }
        return project.portClaim(port, saved, others, projects)
    }

    @Test
    fun namesTheProjectsOwnService() {
        assertEquals(PortClaim(3000, "web", "", next = 3002), claim(3000, "shop"))
        assertNull(claim(3000, "shop", editing = "web", saved = 3000))
    }

    @Test
    fun namesAnotherProjectsServiceUnlessThePortWasThereAlready() {
        assertEquals(PortClaim(5000, "site", "Blog", next = 5001), claim(5000, "shop"))
        assertNull(claim(5000, "shop", saved = 5000))
        assertNull(claim(6000, "shop"))
        assertNull(claim(5000, "box"))
    }

    @Test
    fun aCopyComparesWhereItListens() {
        assertEquals("web", claim(3000, "shop-copy")?.service)
        assertEquals("admin", claim(5001, "shop-copy")?.service)
        assertNull(claim(5000, "shop-copy"))
    }

    @Test
    fun nothingForAFreePortOrNone() {
        assertNull(claim(8080, "shop"))
        assertNull(claim(0, "shop"))
        val last = projects[0].portClaim(65_535, 0, listOf(Service("z", 65_535)), emptyList())
        assertEquals(0, last?.next)
    }
}
