package controller

import (
	"fmt"
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/gin-gonic/gin"
	"github.com/stripe/stripe-go/v81"
	"github.com/stripe/stripe-go/v81/checkout/session"
	"net/http"
	"strconv"
	"strings"
)

func riverLiveStripe() bool {
	return isStripeWebhookEnabled() && (strings.HasPrefix(setting.StripeApiSecret, "sk_live_") || strings.HasPrefix(setting.StripeApiSecret, "rk_live_"))
}

func riverPurchaseLink(c *gin.Context, id int64, x riverAction) {
	if id <= 0 || x.Amount < 500000 || x.Amount > 1000000000000 || x.Amount%10000 != 0 || !riverLiveStripe() {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	ref := fmt.Sprintf("river-buy:%d:%s", id, x.ID)
	dest := paymentReturnPath("/dashboard/partner/wallet")
	params := &stripe.CheckoutSessionParams{
		ClientReferenceID: stripe.String(ref), SuccessURL: stripe.String(dest), CancelURL: stripe.String(dest),
		Mode: stripe.String("payment"), LineItems: []*stripe.CheckoutSessionLineItemParams{{
			Quantity: stripe.Int64(1),
			PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
				Currency: stripe.String("usd"), UnitAmount: stripe.Int64(x.Amount / 10000),
				ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{Name: stripe.String("RIVER wholesale credits")},
			},
		}},
	}
	params.SetIdempotencyKey(ref)
	params.Context = c.Request.Context()
	client := session.Client{B: stripe.GetBackend(stripe.APIBackend), Key: setting.StripeApiSecret}
	result, err := client.New(params)
	if err != nil || !strings.HasPrefix(result.URL, "https://checkout.stripe.com/") {
		common.ApiErrorT(c, "Payment provider unavailable")
		return
	}
	common.ApiSuccess(c, gin.H{"url": result.URL})
}

// This hook runs only after the native Stripe endpoint verifies the signature.
func handleRiverProcurement(c *gin.Context, event stripe.Event) bool {
	if event.Data == nil {
		return false
	}
	ref := event.GetObjectValue("client_reference_id")
	if !strings.HasPrefix(ref, "river-buy:") {
		return false
	}
	parts := strings.Split(ref, ":")
	if len(parts) != 3 || event.ID == "" || !event.Livemode || !riverLiveStripe() {
		c.Status(http.StatusBadRequest)
		return true
	}
	id, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil || id <= 0 {
		c.Status(http.StatusBadRequest)
		return true
	}
	if event.Type != stripe.EventTypeCheckoutSessionCompleted && event.Type != stripe.EventTypeCheckoutSessionAsyncPaymentSucceeded && event.Type != stripe.EventTypeCheckoutSessionExpired {
		c.Status(http.StatusOK)
		return true
	}
	var checkout stripe.CheckoutSession
	if common.Unmarshal(event.Data.Raw, &checkout) != nil || checkout.ID == "" || checkout.Currency != "usd" || checkout.AmountTotal <= 0 || checkout.AmountTotal > 100000000 {
		c.Status(http.StatusBadRequest)
		return true
	}
	paid := string(checkout.PaymentStatus) == "paid"
	if !paid && event.Type != stripe.EventTypeCheckoutSessionExpired {
		c.Status(http.StatusOK)
		return true
	}
	_, _, err = service.RiverConsole(c.Request.Context(), service.RiverCommand{Agency: id, Fingerprint: event.ID, Action: gin.H{"Op": "platformPayment", "Original": parts[2], "Reference": checkout.ID, "Amount": checkout.AmountTotal * 10000, "Enabled": paid}})
	if err != nil {
		c.Status(http.StatusServiceUnavailable)
		return true
	}
	c.Status(http.StatusOK)
	return true
}
