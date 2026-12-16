export interface PaymentGatewayRequest {
  paymentRef: string;
  amount: number;
  methodCode: string;
  billNumber: string;
}

export interface PaymentGatewayResponse {
  success: boolean;
  providerName: string;
  providerTxnRef: string;
  isTestMode: boolean;
  message: string;
}

/**
 * Payment gateway abstraction separating physical counter cash handling from digital gateways.
 * `TestDigitalPaymentProvider` (`isTestMode: true`) explicitly marks simulated UPI/Card transactions
 * so evaluators and operators never confuse academic test runs with live banking settlements.
 */
export interface PaymentProvider {
  name: string;
  isTestMode: boolean;
  processPayment(req: PaymentGatewayRequest): Promise<PaymentGatewayResponse>;
}

class CashPaymentProvider implements PaymentProvider {
  name = "CASH_COUNTER";
  isTestMode = false;

  async processPayment(req: PaymentGatewayRequest): Promise<PaymentGatewayResponse> {
    return {
      success: true,
      providerName: this.name,
      providerTxnRef: `CASH-${req.paymentRef}`,
      isTestMode: false,
      message: "Cash collected at counter",
    };
  }
}

class TestDigitalPaymentProvider implements PaymentProvider {
  name = "TEST_DIGITAL_GATEWAY";
  isTestMode = true;

  async processPayment(req: PaymentGatewayRequest): Promise<PaymentGatewayResponse> {
    if (req.amount <= 0) {
      return {
        success: false,
        providerName: this.name,
        providerTxnRef: "",
        isTestMode: true,
        message: "Amount must be greater than zero",
      };
    }

    return {
      success: true,
      providerName: this.name,
      providerTxnRef: `TEST-PG-${Date.now()}-${req.paymentRef.slice(-4)}`,
      isTestMode: true,
      message: "Test/Mock digital payment authorized (configure live gateway credentials for production)",
    };
  }
}

/**
 * Resolves the payment processor adapter for the requested method.
 * Always defaults non-CASH methods to `TEST_DIGITAL_GATEWAY` until production merchant keys are configured.
 */
export function getPaymentProvider(methodCode: string): PaymentProvider {
  if (methodCode.toUpperCase() === "CASH") {
    return new CashPaymentProvider();
  }
  // Clearly labelled test/mock provider until live gateway credentials are configured
  return new TestDigitalPaymentProvider();
}
