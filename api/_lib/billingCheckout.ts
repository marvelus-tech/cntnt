import type Stripe from "stripe";
import {
  type BillingSku,
  catalogForSku,
  isBillingSku,
} from "./billingCatalog.js";

export function envPriceIdForSku(
  sku: BillingSku,
  env: NodeJS.ProcessEnv,
): string | null {
  const key = catalogForSku(sku).envPriceKey;
  const value = env[key]?.trim();
  return value || null;
}

export function checkoutLineItemForSku(
  sku: BillingSku,
  env: NodeJS.ProcessEnv,
): Stripe.Checkout.SessionCreateParams.LineItem {
  const def = catalogForSku(sku);
  const priceId = envPriceIdForSku(sku, env);
  if (priceId) {
    return { price: priceId, quantity: 1 };
  }

  const productName = `R33L ${def.name}`;
  if (def.checkoutMode === "subscription") {
    return {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: def.priceUsdCents,
        recurring: { interval: "month" },
        product_data: { name: productName },
      },
    };
  }

  return {
    quantity: 1,
    price_data: {
      currency: "usd",
      unit_amount: def.priceUsdCents,
      product_data: { name: productName },
    },
  };
}

export function parseCheckoutSku(raw: string | undefined): BillingSku | null {
  const trimmed = raw?.trim();
  if (!trimmed || !isBillingSku(trimmed)) return null;
  return trimmed;
}