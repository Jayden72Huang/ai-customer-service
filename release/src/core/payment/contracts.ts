export interface SubscriptionState {
  id: string; customerId: string; priceId: string; quantity: number;
  amount: number; currency: string; status: string; currentPeriodEnd: number;
  latestInvoicePaid: boolean; cancelAtPeriodEnd: boolean;
}
export interface CheckoutState {
  id: string; customerId: string; subscriptionId: string; priceId: string;
  quantity: number; amount: number; currency: string; paymentStatus: string;
  clientReferenceId: string | null;
}
