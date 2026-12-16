package service

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestRiverAuthenticationFailsClosed(t *testing.T) {
	t.Setenv("RESELLER_INTERNAL_SECRET", strings.Repeat("a", 32))
	t.Setenv("RESELLER_INTERNAL_URL", "")
	_, err := AuthenticateRiverKey("invalid")
	require.Error(t, err)
	for _, body := range []string{"{}", "{\"Agency\":1,\"Models\":[\"image\"]}"} {
		remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(body))
		}))
		t.Setenv("RESELLER_INTERNAL_URL", remote.URL)
		_, err = AuthenticateRiverKey("invalid")
		remote.Close()
		require.Error(t, err)
	}
}

func TestRiverReservationRetryAndOutbox(t *testing.T) {
	for _, endpoint := range []string{"/v1/responses", "/v1/messages"} {
		t.Run(endpoint, func(t *testing.T) { checkRiverBilling(t, endpoint) })
	}
}

func checkRiverBilling(t *testing.T, endpoint string) {
	var reservations, settlements, releases atomic.Int32
	secret := strings.Repeat("a", 32)
	id := RiverIdentity{Agency: 7, Key: "device", Version: "v1", Customer: "customer", Models: []string{"image"}, Group: "default"}
	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var op riverOperation
		if r.URL.Path != "/internal/gateway" || r.Header.Get("Authorization") != "Bearer "+secret || common.DecodeJson(r.Body, &op) != nil {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if op.Op == "auth" {
			payload, _ := common.Marshal(id)
			_, _ = w.Write(payload)
			return
		}
		if op.Key != id.Key || op.Version != id.Version || op.Agency != id.Agency || op.Token != "" || (op.Op != "release" && op.Amount <= 0) {
			w.WriteHeader(400)
			return
		}
		switch op.Op {
		case "reserve":
			reservations.Add(1)
			_, _ = w.Write([]byte("{\"Status\":\"reserved\"}"))
		case "release":
			releases.Add(1)
			_, _ = w.Write([]byte(`{"Status":"released"}`))
		case "settle":
			if settlements.Add(1) == 1 {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
			_, _ = w.Write([]byte("{\"Status\":\"settled\"}"))
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer remote.Close()
	t.Setenv("RESELLER_INTERNAL_URL", remote.URL)
	t.Setenv("RESELLER_INTERNAL_SECRET", secret)
	t.Setenv("RESELLER_OUTBOX", t.TempDir())
	identity, err := AuthenticateRiverKey("test-credential")
	require.NoError(t, err)
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Set(RiverIdentityKey, identity)
	start := time.Now().Add(-time.Second)
	ctx.Request = httptest.NewRequest(http.MethodPost, endpoint, nil)
	info := &relaycommon.RelayInfo{RequestId: "request", OriginModelName: "image", RequestURLPath: endpoint + "?private=value", ReasoningEffort: "medium", StartTime: start, FirstResponseTime: start.Add(100 * time.Millisecond), IsStream: true}
	require.Nil(t, PreConsumeBilling(ctx, 100, info))
	require.Nil(t, PreConsumeBilling(ctx, 80, info))
	require.Nil(t, PreConsumeBilling(ctx, 120, info))
	require.Equal(t, int32(2), reservations.Load())
	if endpoint == "/v1/messages" {
		info.Billing.(*riverBilling).usage(4009, 71, 0, 51456, 23, false, false)
	} else {
		info.Billing.(*riverBilling).usage(55465, 71, 0, 51456, 0, false, true)
	}
	require.Error(t, SettleBilling(ctx, info, 90))
	info.Billing.Refund(ctx)
	require.False(t, info.Billing.NeedsRefund())
	paths, err := filepath.Glob(filepath.Join(riverOutbox(), "*.json"))
	require.NoError(t, err)
	require.Len(t, paths, 1)
	b, err := os.ReadFile(paths[0])
	require.NoError(t, err)
	require.NotContains(t, string(b), "test-credential")
	var op riverOperation
	require.NoError(t, common.Unmarshal(b, &op))
	require.Equal(t, "settle", op.Op)
	require.NotNil(t, op.Metrics)
	require.Equal(t, endpoint, op.Metrics.Endpoint)
	require.Empty(t, op.Metrics.IP)
	require.Equal(t, 100, int(*op.Metrics.FirstMS))
	require.Equal(t, 4009, op.InputTokens)
	require.Equal(t, 51456, *op.Metrics.CacheRead)
	if endpoint == "/v1/messages" {
		require.Equal(t, 23, *op.Metrics.CacheWrite)
	} else {
		require.Zero(t, *op.Metrics.CacheWrite)
	}
	require.Equal(t, start.UnixMicro(), op.Metrics.StartedUS)
	require.NotContains(t, string(b), "private=value")
	require.NoError(t, deliverRiver(paths[0], op))
	require.NoFileExists(t, paths[0])
	require.NoError(t, SettleBilling(ctx, info, 90))
	require.Equal(t, int32(2), settlements.Load())
	require.Zero(t, releases.Load())
	failed := &relaycommon.RelayInfo{RequestId: "failed", OriginModelName: "image", RequestURLPath: endpoint, StartTime: start}
	require.Nil(t, PreConsumeBilling(ctx, 100, failed))
	failed.Billing.Refund(ctx)
	failed.Billing.Refund(ctx)
	require.Equal(t, int32(1), releases.Load())
	require.False(t, failed.Billing.NeedsRefund())
}

func TestRiverWriteProofBindsOnlyOneDigest(t *testing.T) {
	bind := func(data string) (VerificationBinding, error) {
		return BindVerificationOperation(VerificationOperation{Scope: VerificationScopeRiverWrite, Context: []byte(data)})
	}
	a, err := bind(`{"digest":"` + strings.Repeat("a", 64) + `"}`)
	require.NoError(t, err)
	b, err := bind(`{"digest":"` + strings.Repeat("b", 64) + `"}`)
	require.NoError(t, err)
	require.NotEqual(t, a, b)
	for _, data := range []string{`{}`, `{"digest":"abc"}`, `{"digest":"` + strings.Repeat("q", 64) + `"}`, `{"digest":"` + strings.Repeat("a", 64) + `","user_id":1}`} {
		_, err = bind(data)
		require.Error(t, err)
	}
}
