/** A review of the demo checkout, with the same feedback in the picture and in words. */
export const CHECKOUT_SHOT = {
  workspace: "w_checkout",
  pathname: "/checkout",
  overall: "Keep the checkout compact on desktop. On phones, give the payment action more room.",
  markers: [
    { selector: "#apply", note: "Put Apply below the coupon field at phone width." },
    { selector: "#pay", note: "Make the payment button easier to find and keep the total in its label." },
  ],
} as const;
