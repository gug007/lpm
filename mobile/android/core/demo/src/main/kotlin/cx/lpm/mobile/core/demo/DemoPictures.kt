package cx.lpm.mobile.core.demo

import java.util.Base64

/**
 * The storefront's cart icon in the demo's commits: drawn when the cart API was
 * rate-limited, and again with its badge's fix (iOS `DemoPictures`).
 */
internal object DemoPictures {
    const val CART_ICON = "public/cart-icon.png"
    private const val ADDED = "c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056"
    private const val REDRAWN = "9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634"

    /** What `fileChunk`'s `git` asks for; null when there's no such version. */
    fun version(path: String, git: Dict): ByteArray? {
        if (path != CART_ICON) return null
        return when (git.string("commit") to git.string("side")) {
            ADDED to "new", REDRAWN to "old" -> Base64.getDecoder().decode(BEFORE)
            REDRAWN to "new" -> cartIconNow
            else -> null
        }
    }

    val cartIconNow: ByteArray get() = Base64.getDecoder().decode(AFTER)

    private const val BEFORE =
        "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAH9ElEQVR4nOyda2wVRRTH/7P3XtqC" +
            "lgIWRVttKS1QaLRQwRJQ8VGDikGDxkQ/qIWiiahAKcgHwUQJ0PIKapBQwEQ/aPyASkSBBIk8AtIW" +
            "aOmD0gcUeVPa8urr7jizQL2P7Qvu7Czc+SW3vTu7d5ue/86ZM+fM3XXiFnl3+sJIEuIar1E6igJx" +
            "hCCGNccCpDfuamg9+1HF/s8qUFqpE7KPuB3bcpfPrMUtQLpzcMYnywe4na3TCaUvg5AkKDyg+ZTi" +
            "d4fb9c2aFTNOdfVTXRKAG153tmaBYhr7RBgU7UNxjYKuZkJkd0WIDgVQhr8NbgoBbeGapZnn2zvM" +
            "0d6OjIxvXXro1UXM1XzIjO+ConswmxFCUpkI4SlJk7fk5W3SzQ8zIX3Gsr5Ec//G9o6B4vah2E11" +
            "x0SzgVrzbXh6wQInHO5NyvgBhNtSc/9i2NYHPwHiLvf6inWLVCgCCgvTx3Lb+rZ7jQFTZ+W8z9Sa" +
            "D4UQ2IWdMjL1hTP5e7bs92i7zpSPV9xPXc3VBCQUCnGw6KhVowM3ZGed5pttLoi6Wj5XxrcAFs47" +
            "dMz9f5MxJTM7ls3iypmfckAhHo9eYPQAZvz5yvgWwnsBJQv42+suiNAnoLAY+jT/STJm5QzRCS2B" +
            "wnI0SoZqOvRJUEiB257PzB6DQhaPOdmA8AAUcmC2ZwUtEgOFFFgl8QEnmwioHiAJbnvugkKgkATp" +
            "rUEhFSWAZJQAklECSMYJQfQMC8WIpHj0jbi3w+NOna3FoeIKNDW3IBgRIkD4vT0xf8Y7xu+ucO5C" +
            "HT7LWY/WVjeCDSEuaGRSQpeNz4nsF4Fnx45AMGKbMWD44FgEI0IEOFRSCbdb79Zn4mOj4HQEX01I" +
            "yBhw4WID5i1ai8SER9odhJ8bl4Kw0B5t2w6HhoS4KBQfOYZgQlgUVFvXgJ37CtvdHzUgEsnD473a" +
            "hiXEBJ0A0saAknJ/Qw+Nj0GwIawHdMbhI9V+bdEPRuKVNPutiNR1ir0FxSxcrkegkSbA2fN1uFh/" +
            "CX16e48RE5+355LUCeNH4YuV37OJ4wUEEqlh6OGyatwp9OjhQsqjgxFopApQXH5nDbh1DZcRaKS5" +
            "IE5RaRXuJET0WKkCXGtsQs3Jc8bg60np0eMorzoBWSQMjMbguGivthOnzhmhdaCRKgCn5OgxPwG4" +
            "ML9u2Q1ZzMx43a+toKgcIpCeCyo2CUcT2YRMFqEhPfyufk5+4V0qQNnRGr+8UQiLOGKi5SzW4LNz" +
            "TfM2y4WL9YYLEoF0AVrdblQc+9evXVYv4EUkX/IOHYEobJGONsv/JMY/AqtxOZ2mafF8Qf6fYw8B" +
            "TOYDg2Iesjw9nTQ0Fk6n99+8fOUaKqpPQhS2EKDq+Cm/mjBPT5sNhiLxzc5y8grFuR+ObSpi5tGQ" +
            "dW6IEIJHE+P82vODRQDZ6Wk+5oSFeq/S5PORkvLjEImNeoC/AHyC5msUUZhFPweLK0AphUhsI8CZ" +
            "8xfRcPmqX/vwIdYU60ckJfi1iZp8eWKrlXGFrJjvixXhKI+47unlfTcevkbJimShrQQwG4iHWiBA" +
            "son7KSytREtrK0Rjrx5gcsX16xOO/vdFQCQjTQQoKBLvfji2EoBHHWY5F5G9gA/0/fp432dQ13Um" +
            "wFFYge1WR5vNiocJzAuZTb5KK2rQ2NQMK5BeD/ClmFWd0p5M8WobMuhhYaslUkcO82sTPfnyxHYC" +
            "lFVcT0/zVMRN+FzAqtUSPO4/YJH74djOBfH0tMxyZCXLS9VfugKrsOU3ZGSulth/sAxWYksBtu8q" +
            "wJWr12A1p8/WYvvuAliJ7cYADo9Aclb/ZKSje/W05iZefHXG4bKqbi+rv11sKQCHzwdE1WHthPqW" +
            "pGSUAJKxrQvyhBfKJ00Yi8i+13NC52rrsHHzThSVdS9bGajzBBLHiDFpC2BTeJnw1Qnj8PZrzyMi" +
            "/B64XE7jxd+PTk6EphEcqTxh2XlEYGsXlDAwCi8+M5rf9tcP3vbSs08YaQqrziMCWwswYfzoDvfz" +
            "K/uFpx6HVecRga3HgOgH+9vqGBGoKEgythag5uRZWx0jAlsL8OeOfzrcz1PHm7fvhVXnEYGtBeCL" +
            "tbb9ndfu/k3b9hj1A6vOIwIyJTNb7MqjADCgfz+kPZXSVhvmBt2yY3+3vzIaqPMEkjtCgLsZFQVJ" +
            "RrvxbESFFGi9xvzPaSikwG3P0lBKAFlw22tMBiWALCiMZ8gcgEIWBzQN2kYopMBtb2TI0zOXlBKQ" +
            "wN+LRdEuFLQsNydriHZj6w8oLIYYnscQwO12r2CKNEJhCdzWelPLUv7eEGDDik+rmSIrobAIsnL9" +
            "qnnGoqe2VERjU8hCNSsWD8t8N1BN//LmdpsAP6z6qIH1jQ+gEAolmLpuyZxLN7e9boyQv2drUfKY" +
            "tDAWGo2FIuCw1MPidTmzvVy9yUINStJn5fxFCJ6EImDwolvu0syX+IM7PdtN0tGE6s0tk9lHxH5H" +
            "P4hgxq9pbA5509f4HNN6AB+htYbeg9gnV0NxW7B681rHpfA4Y4w1gXR2gvTM7GnMeX2tnjfcPdhV" +
            "72Y2m7Y2Z3ZuR8d1atSC3Vvzksc99yN0hDK5hrOUhRKiIyha2ETrO+qgb+VmZ23t7PBOe4AnU7IW" +
            "RzFd57JQKl09f94b5tyvsMt+DXHQZWuXzOnySt9uCeDJe5nZqWwAeYP95VGU0D6sib8i7nZhbqRs" +
            "6ggldex3LXvtorr+c+7yOftwC/wHAAD//yv7lcwAAAAGSURBVAMAXiLSOD11nnIAAAAASUVORK5C" +
            "YII="

    private const val AFTER =
        "iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAYAAADnRuK4AAAOdElEQVR4nOydeXAUVR7Hv69nJhdJ" +
            "ICQZglwRAoiAHBqRQ11ZuVXcVVZLRQnBqv3DXXXVVdS1VlHBwnVdrS1LIZGCBXG9UItDFI+VY1mQ" +
            "gBwiTDjCPbkgCWSSmem37w2GChDm7Ol+3fM+VcnM9HTP66S/8/u9936/32s74khBUdVkKOowUOQR" +
            "ECfb5KQETlDqJISkQqIZlNJGEOImFG720k1B3SA4DlXZ6Ho351PECQIN6X7PyaykZN8kEHUyIRjP" +
            "Pj4dEgGgDZRiFbsey5o9jhUVSzrUQiM0EVBBsXsIszKzmVUZB4nwMOu0SqXkL/tKczcjRmISUK9i" +
            "dwEzmbPZx9zBLI6m1kwSX5hFoiD0Q1Uhz+6bl7sHURLVRe85taa74vA/y0RTxF7aITEzPialUg/w" +
            "/KHS3KOIkIgF1LO4cpJCsYSJJxMSy8AsUh17mOoqzf0skuOUSHYuKK58jonncyke6/HLNV3Wq8j9" +
            "TETHhbNT/jSaYrdVLWA73wWJ5WHWaLGnPufBwx+QxlD7hhRQ/jR3nkNhQ0BCBkGSMFCgzGvDpIPv" +
            "5B4Ltl9QF8Ytj8OGlVI8iQezLEMcfiznGgi2X1AB2W2VC9lHDYYkIeEi4l2XYPtcUkAF06ueYlM7" +
            "UyBJaHi/l2shyPsXU1BUfSeLYb1PIhylSawJ6w+pFMqk8pLsVRe+d5GA+k6vzPCDlrOwRC4kkl9g" +
            "E9cn4LH1cS3Ormu9/SILw8TzjBSP5EJYd6YTkv1PX7y9FYEQRZJvD9s5GRLJBVBKPdSb2qN8UYa7" +
            "Zdt5FsiW5HtBikdyKZhnSlGSPC+ct63lSe8ZVf2oSrezKW0bJJJLwGap/ZTYBpeXdNzBX5+LpFNV" +
            "/TtTmBSPIOQ3H8EoTxkKG3cgx1+L9v56ZKqnA+/VKe1wypaBKlsWNqUOwNqUITiQ1AV6EDAw1Pcq" +
            "ezo+8Jr/4iMvFahir5IgMZTf1K/B1FOfo6v/RETHHbZ1wsL2t2FZxmjEHYpm2qTk8hFZoA/kI5gk" +
            "xWMshY3b8eGRRzGzZn7E4uHwY56umYd/H3kM1zVuQ1xhWqEp6kT+VDn7GrdDYgh26sOT1fPxT/fL" +
            "6O47jljJ9x3FG+45gc9UqIp4oYAGXNjZPhDFBJmQqj+ZrF/zWuVcXNW0F1pzR8MadPMxq5TzR9Sx" +
            "/pLmUDKGP5CCGdXXEapugERXeniP4B8n5uAyfxXiyVFbDh7u9BQOOrTvZFOiDFegqtdBois25rae" +
            "rX4n7uLh8DYerVkUaFNzmHYUSkg+JLryRM0CDGqKuhAiYkZ4tgXa1B6apxD2CxLdGN64Fb9l/RO9" +
            "4W3ytrWEzQnlKbzsGBJd4KOih2v/BaP4Q+0SaAmlJF9ho698SHRhYsN/0JN1no2iwHsIYxvWQyvY" +
            "wJ1ZIOnCdMMI13Uhd9evhFZQ7sJk9F0fsn216N/sgtHwc8jxabO2ArNA7WXKqk7ceGazEHO1/Bxu" +
            "OBPzmgrnkHXtOjFAAOvTQh/vQWiFFJBOZPtPQRS0PBcpIJ3I9p+EKHT2VUIrpIB0orNfu4sWK1qe" +
            "ixSQTiRTL6yIMAIa3s+BPl3syEyLbKxS26Bi9yE/Nu8V+wJVK+3ZNz/+wdNw4OeiFYYLKCud4G8P" +
            "ZmJUfwdi4cAJP+6afZIJikJEqm0dhBFQDTsXrTB8HuilBzJiFg8nv5MNc4rikDilEdUaXrRYOWrX" +
            "rm7UUAFddbkdNw/RLhX7pkFJgc8Uke3JBRCFPUn50ApDBTQwX/uLPeEaMSMz36YVQgTnys9hdbvh" +
            "0ApDBaTG4T864koxi0sqHJdhZ5LxVoifg2X6QDsPap9m2a+bLdAxF5GP038No1maMQFaYqiAftzv" +
            "w7c/NkNrRvQT0wqtSL8BLkc3GEW5oytWp4+Alhg+CvtzST2+36HtHM6IK2Mf1cUDlSh4u4Nxi769" +
            "kXUvtMbwIcvJ0xTFr58KTCT27WpHRmpw9zOQjbJ+NTC4hbl+gLhFtt+xzvSn6TdhcsM30BPuPjek" +
            "ar/cpTBj3g0/eQM/oRgUhoDyshT0cNpw0O2HiMzpOB353iO6VWZsT+qNuR2nIR6YLqFsG+s3nWkK" +
            "PXwb2V9MN8bxEzueyH0MFfb4ZxPzNv7kfDzQZjwwZTB17U4vxg4NboV+d30KsjNE/n6kYUPjXDhW" +
            "vYrOh+OzGMKm5P6YmftwfEqbf4H0Lq4UM3gUhHtuSsFf77XGveyo34/GN99E8/Ll0BLez5rdcUag" +
            "4x5PTGmB1u+yTmoEsdmQ9sgjcIwcica33oJ66BBigQ/VX8u6H5tSB0IPTCkgHnk/XqsGOstWwVFY" +
            "GPhpXrECnqVLoR47FtHxfIGpRe1vxScZ+k5WmtKFcV6elo47R6XAqqgVFfBu3Ajvli1Qq6tB6+pA" +
            "6+sD75GMDJDMTCjZ2XAMHYqG/tdi+GvtYASmzUhcz4b8VhaQ0r07kvnPlNATjzU1fCGpGhiBaQW0" +
            "bqf2IRCzsqsiDku3hIlpOxE883D3YTEnCvVmzVbjvkym7oVKK3SWr8qaYBSmrspYt6sZxeNSQ+63" +
            "cE0jTp0231jhlmHJuLxT8KW7/7vbG4gnGoWpBbTxZy98fgq7LXgAtszlw/JNxn1Lo0Fhf9J9o0MP" +
            "Er4qM9YKm9qFeVnfcYsrdAdS5LjYpSjs40BWeujLs3KzB0Zi+pm49WFE8EcKmh8UjDFDQ6ekbD/g" +
            "Q+UpY12z6QUUTke6c0dbIL3DTIy/OnRxwJdbjB9EmF5AVkjvuBBereLsEPrSfFlmfL/OEsGkdWEE" +
            "V0XNk26LsUNDW599x30oP2b8PJglBLR+V2hTPspEFmjM0NDnuloA98VJGAuUlkyErVptTa/ONvTM" +
            "C32eq3+QAtIMnt5RXRf6zjQjBS06bE047st9UsWOg8bFv1pjmYSacOrLRC33aU04w/dVm8WZFLWM" +
            "gNaFMR90dYEdDoG9WG57ggE9wnBfZeLEAC0joO/CsEA85DGsr7hWaEJh6NAFX1Drfz+Lk9JrGQHV" +
            "N4aX3iFyP2hcGO7LyNSNtrDUQuPhDOdFXb2jQzuCa3qbZ/TVgqUEtC4MAfHVO0KVTxvBGDb6IiT4" +
            "eXmaaVh/o55YSkA8N4and4TiBgFr58MZfX29rRlewZIwLSUgs6Z3JDt4qMU8s8+tsdzNVsyY3nHz" +
            "4GQk2YO7r2YfZR1o8ZLiLCcgM6Z3hOO+eLimScCCXMsJyGzpHQ6m49GDQgtIhNyftrDk/cLMlN4x" +
            "qn8SUpKCuy9KqaGVF8GwpIDMlN4xNgz3tWmPz9DKi2AkrAUSIb2DV16MHhxaQCKOvlqw5N16eHrH" +
            "iVoVnUKs3vHQbWnYvt+4tAi+AFY4lRdf/CBuSZJlb/e0lo3G7gix+AJfazHUeotGwysvTpwMnetk" +
            "FJa96W446R1mQNTRVwuWtUBWqZsX2X1xLGuB+OodP1WIkfYZLfuO+7H/hNgrkFj6vvEbdpvbja3e" +
            "In49v6UFJFryVaR8tFYKyFA27fEKUXwXDYu+9gi70n5rLC0gzu/frAvMCZmJD773YNaSBpgB067S" +
            "GgkpbKrn7htThcxEbE1NvYotLi9+OmQeq5kQApLED8u7MEl8kQKSxIQUkCQmLBvKCEWnDgqmj0tF" +
            "v2529Oly9t+w54iPdWB9eHd1Y+BeHGZsS28SshM9qTAZz09NR2Za26MyviTwzAX1mqyAqmdbRpBQ" +
            "AkpLBl58IAO3XBt6CRXOe9968NLSBjRHEVLTsy0jSag+ULdcG8YNDe+CcvjNXHrmRVe9oWdbRpIw" +
            "AuLVD3NnZEa0vAvf95XizMCxorZlNAkjoCEFDlzRNfKrw2vp+bGitmU0CSOgrtnR/6mRHqtnW0aT" +
            "MMP4LjnR+4ZIj9WzLaNJGAFt3Rd9clmkx+rZltEkjIBiSW+N9Fg92zKahOkDVdXRqCbr+DH8WFHb" +
            "MpqEmgd6YUkDTnvCv0CnmyieXxxdYpeebRlJQgmIx5xeX3Ym7P1f/+RM1EV9erZlJAkZC7t5SBJm" +
            "T8tA+3Ztx6fqzlA8UVKPb7bFHp/Ssy0jSNiMxLwsBUVj246Ql37RqKk10LMtvZEprZKYkAllkpiQ" +
            "ApLEhML81ylIJFHAtaMQiuOQSKKAa4dbICkgSVRw7dhBpIAkUUICFohIAUmigmtH9oEkUXO2D0TI" +
            "VkgkUcC1o5TbOq6RQ3lJpFCKOq4dBe8QngK3ChJJJBCs5NoJzEQzC7QMEkkEtGgmICDiUVawLdZY" +
            "F1cSf5hW7BTL+dOAgFyLs+so6DeQSMKAa+Xn0tx6/vxcMJUS++OQSMLBZnus5ek5AZWXdNzB/Nr7" +
            "kEiCwDXimpe9s+X1eekcPr/9KTY8M+e6uJK4Qyn1+GF/svW28wR0YEHWAUIwHxJJG1CivL2/JOtg" +
            "620XJZSpzSnPcaVBImkFnzgkavJLF26/SEDlizLc7OEhSCStUBVS5Ho3o/LC7W2mtLpKnSXMCr0C" +
            "iQSBvs8r++bnfNzWe0GWbqekoLjyfQIyBZLEhdKP9pbmTgnE3tsgSFI9oT5/7v3sE2S0PmGhP3rV" +
            "3PsuJR5O0KqMAwuIhxLbrawDdQiShIIp5jALlU7kGgi2X8iyHtf87MOe+py+TESLIUkI+LX21OX0" +
            "2bMw50iofSO6fU2vIvczhJBZbK5I7NveSKKCCYcSQp/bW+J8MdxjIhZCwfTK25hLfI9pKA0Sy8Dn" +
            "edjDVFdp7meRHBdxZSpvoImS3uzp2+zH3He1lXB8TDzzvHZcEal4ODG5op4PVvZR/JjFnk6Rbs1c" +
            "cHfFfn9ECWaWlzhdiBJNLnrP6ZXXKITOYhoaD4nwsInBL9iVn+kqcZYhRjS1Gt3vOZmVlOKdyE7x" +
            "dmaRmJhIOiQCQBuYxVkFqnza3GRfXrGkQy00Iq5up6CoajIUdRgzlnnMOjnZJiczmU72FXCy0Vwq" +
            "JJrBrEojCHGzKT8ey3QzD8UelWOqoq7bN9+5AnHi/wAAAP//g7xpxwAAAAZJREFUAwCrQz5/36ux" +
            "IwAAAABJRU5ErkJggg=="
}
