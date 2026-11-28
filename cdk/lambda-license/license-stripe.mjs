/* The Stripe calls the license service makes, over plain fetch —
 * no Stripe SDK to bundle. Stripe takes form-encoded bodies. */
const API = "https://api.stripe.com/v1";

/** The first API version that takes a subscription's invoice_settings
 *  (description, footer, custom fields) on Checkout. Only the calls that
 *  set them send it; the others keep the account's own version, so
 *  their answers don't change shape. */
const INVOICE_SETTINGS_VERSION = "2026-10-28.endive";

/** The key as a custom field on the customer's invoices — so it's in
 *  every invoice Stripe emails — and as metadata, to find the customer
 *  in the dashboard. */
const keyFields = (licenseKey) => ({
  "invoice_settings[custom_fields][0][name]": "License key",
  "invoice_settings[custom_fields][0][value]": licenseKey,
  "metadata[license_key]": licenseKey,
});

export function createStripe(secretKey, fetchImpl = fetch) {
  async function call(method, path, params, version) {
    const response = await fetchImpl(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${secretKey}`,
        ...(params && { "content-type": "application/x-www-form-urlencoded" }),
        ...(version && { "stripe-version": version }),
      },
      body: params && new URLSearchParams(params).toString(),
    });
    if (response.status === 404) return null;
    const body = await response.json();
    if (!response.ok) {
      throw new Error(`Stripe ${method} ${path}: ${response.status} ${body?.error?.message ?? ""}`);
    }
    return body;
  }
  return {
    createCheckoutSession: (params) =>
      call("POST", "/checkout/sessions", params, INVOICE_SETTINGS_VERSION),
    getCheckoutSession: (id) =>
      call("GET", `/checkout/sessions/${encodeURIComponent(id)}?expand[]=subscription`),
    getSubscription: (id) => call("GET", `/subscriptions/${encodeURIComponent(id)}`),
    /* A customer made at checkout start, with the key already on it, so
     * the first invoice carries it too. */
    createCustomer: (licenseKey) => call("POST", "/customers", keyFields(licenseKey)),
    createPortalSession: (customerId, returnUrl) =>
      call("POST", "/billing_portal/sessions", { customer: customerId, return_url: returnUrl }),
    /* The same fields on a customer made some other way. */
    tagCustomer: (customerId, licenseKey) =>
      call("POST", `/customers/${encodeURIComponent(customerId)}`, keyFields(licenseKey)),
    /* The memo on the subscription's future invoices. */
    setInvoiceMemo: (subscriptionId, memo) =>
      call(
        "POST",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { "invoice_settings[description]": memo },
        INVOICE_SETTINGS_VERSION,
      ),
  };
}
