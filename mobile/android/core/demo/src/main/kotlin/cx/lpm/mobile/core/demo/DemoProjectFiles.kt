package cx.lpm.mobile.core.demo

// Fixture file contents served by `fileChunk`.

/** A file's text: what the phone's editor saved into it, else the fixture. */
internal fun DemoServer.demoFileText(project: String, path: String): String =
    world.fileEdits["$project\n$path"] ?: demoFileContent(project, path)

internal fun demoFileContent(project: String, path: String): String = when {
    path == "package.json" && project.startsWith("storefront") -> storefrontPackageJson
    path == "components/CheckoutForm.tsx" -> checkoutFormTsx
    path == DEMO_TEST_FILE -> demoSearchTestGo
    path == "app/checkout/page.tsx" -> checkoutPageTsx
    path == "lib/payments.ts" -> paymentsTs
    path == "README.md" && project.startsWith("storefront") -> storefrontReadme
    else -> fallbackFile(project, path)
}

private fun fallbackFile(project: String, path: String): String {
    val name = path.swiftSplit('/').lastOrNull() ?: path
    if (path.endsWith(".md")) {
        return "# $name\n\nNotes for the $project project.\n"
    }
    if (path.endsWith(".json")) {
        return "{\n  \"name\": \"$project\",\n  \"version\": \"0.1.0\",\n  \"private\": true\n}\n"
    }
    if (path.endsWith(".go")) {
        return "package main\n\nimport \"log\"\n\n" +
            "func main() {\n\tlog.Println(\"$project starting\")\n}\n"
    }
    return "// $name\n// Part of the $project project.\nexport {}\n"
}

private val storefrontPackageJson = """
    {
      "name": "storefront",
      "version": "1.4.2",
      "private": true,
      "scripts": {
        "dev": "next dev",
        "api": "npm run api",
        "worker": "npm run worker",
        "build": "next build",
        "test": "vitest run",
        "lint": "next lint"
      },
      "dependencies": {
        "next": "15.3.2",
        "react": "19.1.0",
        "react-dom": "19.1.0",
        "zod": "3.24.1"
      },
      "devDependencies": {
        "typescript": "5.8.2",
        "vitest": "3.1.4"
      }
    }
""".trimIndent()

private val checkoutFormTsx = """
    "use client"
    import { useState } from "react"
    import { Button } from "@/components/ui/button"
    import { Input } from "@/components/ui/input"
    import { formatPrice } from "@/lib/format"
    import { createPaymentIntent, type PaymentMethod } from "@/lib/payments"
    import { PaymentMethodPicker } from "./PaymentMethodPicker"

    type CheckoutFormProps = {
      cart: Cart
      onComplete: () => void
    }

    export function CheckoutForm({ cart, onComplete }: CheckoutFormProps) {
      const [email, setEmail] = useState("")
      const [method, setMethod] = useState<PaymentMethod>("card")
      const [submitting, setSubmitting] = useState(false)
      const [error, setError] = useState<string | null>(null)

      async function handleSubmit(event: React.FormEvent) {
        event.preventDefault()
        setSubmitting(true)
        setError(null)
        try {
          const intent = await createPaymentIntent(cart, method)
          await submitOrder({ email, intent, items: cart.items })
          onComplete()
        } catch {
          setError("Payment failed. Please try again.")
        } finally {
          setSubmitting(false)
        }
      }

      return (
        <form onSubmit={handleSubmit} className="grid gap-4">
          <Input
            type="email"
            name="email"
            label="Email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <PaymentMethodPicker value={method} onChange={setMethod} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Placing order…" : `Pay ${"$"}{formatPrice(cart.total)}`}
          </Button>
        </form>
      )
    }
""".trimIndent()

private val checkoutPageTsx = """
    import { CheckoutForm } from "@/components/CheckoutForm"
    import { OrderSummary } from "@/components/OrderSummary"
    import { getCart } from "@/lib/cart"

    export const metadata = { title: "Checkout" }

    export default async function CheckoutPage() {
      const cart = await getCart()

      return (
        <main className="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:grid-cols-[1fr_360px]">
          <section>
            <h1 className="text-2xl font-semibold">Checkout</h1>
            <CheckoutForm cart={cart} />
          </section>
          <OrderSummary cart={cart} />
        </main>
      )
    }
""".trimIndent()

private val paymentsTs = """
    import type { Cart } from "./cart"

    export type PaymentMethod = "card" | "apple-pay"

    export type PaymentIntent = {
      id: string
      amount: number
      method: PaymentMethod
    }

    export async function createPaymentIntent(
      cart: Cart,
      method: PaymentMethod,
    ): Promise<PaymentIntent> {
      const res = await fetch("/api/payments/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: cart.total, method }),
      })
      if (!res.ok) throw new Error("Could not start the payment")
      return res.json()
    }
""".trimIndent()

private val storefrontReadme = """
    # storefront

    A demo Next.js shop: product pages, a cart, and a checkout flow.

    ## Getting started

    ```sh
    npm install
    npm run dev
    ```

    ## Payments

    Checkout talks to the new payments module in `lib/payments.ts`. Set
    `PAYMENT_API_KEY` in `.env.local` before testing the flow locally.

    ## Deployment

    Merging to `main` deploys to production. `npm test` and `npm run lint` run first.
""".trimIndent()
