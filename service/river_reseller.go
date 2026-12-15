package service

import (
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
)

const RiverIdentityKey = "river_reseller_identity"
const riverSource = "river_reseller"
const RiverReviewKey = "river_reseller_review"

func riverIdentity(c *gin.Context) (any, bool) {
	if c == nil {
		return nil, false
	}
	return c.Get(RiverIdentityKey)
}

type RiverIdentity struct {
	IPs                           string
	Agency                        int64
	Key, Customer, Group, Version string
	Models                        []string
}
type requestMetrics struct {
	StartedUS                  int64
	DurationMS                 int64
	FirstMS                    *int64
	Endpoint, Effort, IP, Mode string
	Stream                     bool
	CacheRead, CacheWrite      *int
}
type riverOperation struct {
	Metrics                            *requestMetrics `json:",omitempty"`
	UserID, TokenID                    int
	InputTokens, OutputTokens, Images  int
	Op, Token, ID, Key, Model, Version string
	Agency, Amount                     int64
}

var riverClient = &http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var errRiverDenied = errors.New("reseller authorization or balance unavailable")

func riverCall(op riverOperation, result any) error {
	endpoint := os.Getenv("RESELLER_INTERNAL_URL")
	secret := os.Getenv("RESELLER_INTERNAL_SECRET")
	if endpoint == "" || len(secret) < 32 {
		return errRiverDenied
	}
	data, err := common.Marshal(op)
	if err != nil {
		return errRiverDenied
	}
	req, err := http.NewRequest(http.MethodPost, strings.TrimRight(endpoint, "/")+"/internal/gateway", bytes.NewReader(data))
	if err != nil {
		return errRiverDenied
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+secret)
	res, err := riverClient.Do(req)
	if err != nil {
		return errRiverDenied
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK || common.DecodeJson(io.LimitReader(res.Body, 65536), result) != nil {
		return errRiverDenied
	}
	return nil
}
func AuthenticateRiverKey(token string) (RiverIdentity, error) {
	var identity RiverIdentity
	if len(token) > 160 {
		return identity, errRiverDenied
	}
	err := riverCall(riverOperation{Op: "auth", Token: token}, &identity)
	if err != nil || identity.Agency <= 0 || identity.Version == "" || identity.Key == "" || identity.Customer == "" || identity.Group == "" || len(identity.Models) == 0 {
		return identity, errRiverDenied
	}
	return identity, nil
}

// An outbox entry contains metering facts only. A lost response is safe to replay.
func riverOutbox() string { return os.Getenv("RESELLER_OUTBOX") }
func queueRiver(op riverOperation) (string, error) {
	dir := riverOutbox()
	if dir == "" || op.Token != "" {
		return "", errRiverDenied
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	path := filepath.Join(dir, fmt.Sprintf("%x.json", sha256.Sum256([]byte(op.ID))))
	data, err := common.Marshal(op)
	if err != nil {
		return "", err
	}
	file, err := os.CreateTemp(dir, ".pending-")
	if err != nil {
		return "", err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(data)
	if err == nil {
		err = file.Sync()
	}
	closeErr := file.Close()
	if err != nil || closeErr != nil {
		return "", errRiverDenied
	}
	return path, os.Rename(file.Name(), path)
}
func deliverRiver(path string, op riverOperation) error {
	var res struct{ Status string }
	if err := riverCall(op, &res); err != nil {
		return err
	}
	if res.Status != "settled" && res.Status != "released" && res.Status != "review" {
		return errRiverDenied
	}
	if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}
func StartRiverOutbox() {
	if os.Getenv("RESELLER_INTERNAL_URL") == "" || riverOutbox() == "" {
		return
	}
	go func() {
		for range time.Tick(30 * time.Second) {
			files, err := os.ReadDir(riverOutbox())
			if err != nil {
				if !os.IsNotExist(err) {
					common.SysError(common.LogText("reseller outbox unavailable"))
				}
				continue
			}
			for _, f := range files {
				if !f.Type().IsRegular() || !strings.HasSuffix(f.Name(), ".json") {
					continue
				}
				path := filepath.Join(riverOutbox(), f.Name())
				raw, err := os.ReadFile(path)
				if err != nil {
					continue
				}
				var op riverOperation
				if common.Unmarshal(raw, &op) != nil || op.Token != "" || (op.Op != "settle" && op.Op != "release" && op.Op != "review") {
					continue
				}
				if deliverRiver(path, op) != nil {
					common.SysError(common.LogText("reseller settlement retry deferred"))
				}
			}
		}
	}()
}

type riverBilling struct {
	info     *relaycommon.RelayInfo
	metrics  requestMetrics
	mu       sync.Mutex
	op       riverOperation
	reserved int
	done     bool
	perUnit  decimal.Decimal
}

func newRiverBilling(info *relaycommon.RelayInfo, identity RiverIdentity, estimate int) (*riverBilling, error) {
	if info == nil || info.RequestId == "" || info.PriceData.FreeModel || common.QuotaPerUnit <= 0 || riverOutbox() == "" {
		return nil, errRiverDenied
	}
	b := &riverBilling{info: info, op: riverOperation{Agency: identity.Agency, ID: info.RequestId, Key: identity.Key, Model: info.OriginModelName, Version: identity.Version}, perUnit: decimal.NewFromFloat(common.QuotaPerUnit)}
	if err := os.MkdirAll(riverOutbox(), 0700); err != nil {
		return nil, errRiverDenied
	}
	path, _, _ := strings.Cut(info.RequestURLPath, "?")
	if len(path) <= 256 && strings.HasPrefix(path, "/") {
		b.metrics.Endpoint = path
	}
	if !info.StartTime.IsZero() {
		b.metrics.StartedUS = info.StartTime.UnixMicro()
	}
	b.metrics.Mode = "metered"
	if info.PriceData.UsePrice {
		b.metrics.Mode = "fixed"
	}
	if err := b.Reserve(max(1, estimate)); err != nil {
		return nil, err
	}
	info.BillingSource = riverSource
	info.FinalPreConsumedQuota = b.reserved
	return b, nil
}
func (b *riverBilling) amount(quota int) (int64, error) {
	if quota < 0 {
		return 0, errRiverDenied
	}
	amount, err := common.WalletQuotaFromDecimalStrict(decimal.NewFromInt(int64(quota)).Mul(decimal.NewFromInt(1000000)).Div(b.perUnit).Ceil())
	return int64(amount), err
}
func (b *riverBilling) Reserve(target int) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.done || target < 0 {
		return errRiverDenied
	}
	if target <= b.reserved {
		return nil
	}
	op := b.op
	op.Op = "reserve"
	var err error
	op.Amount, err = b.amount(target)
	if err != nil {
		return errRiverDenied
	}
	var res struct{ Status string }
	if riverCall(op, &res) != nil || res.Status != "reserved" {
		return errRiverDenied
	}
	b.reserved = target
	return nil
}
func (b *riverBilling) ReserveBeforeSubmit(target int) error { return b.Reserve(target) }
func (b *riverBilling) NeedsRefund() bool                    { b.mu.Lock(); defer b.mu.Unlock(); return !b.done }
func (b *riverBilling) GetPreConsumedQuota() int             { b.mu.Lock(); defer b.mu.Unlock(); return b.reserved }
func (b *riverBilling) finish(action string, actual int) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.done {
		return nil
	}
	b.done = true
	op := b.op
	op.Op = action
	if info := b.info; info != nil {
		m := b.metrics
		if len(info.ReasoningEffort) <= 48 {
			m.Effort = info.ReasoningEffort
		}
		m.Stream = info.IsStream
		if !info.StartTime.IsZero() {
			m.DurationMS = max(0, time.Since(info.StartTime).Milliseconds())
			if info.HasSendResponse() && info.IsStream {
				first := info.FirstResponseTime.Sub(info.StartTime).Milliseconds()
				m.FirstMS = &first
			}
		}
		op.Metrics = &m
	}
	amount, err := b.amount(actual)
	if err != nil || amount > 1_000_000_000_000_000 {
		op.Op = "review"
	} else {
		op.Amount = amount
	}
	path, err := queueRiver(op)
	if err != nil {
		return errRiverDenied
	}
	return deliverRiver(path, op)
}
func (b *riverBilling) usage(input, output, images, read, write int, fixed, inclusive bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	// The report shows cache reads and writes separately. Only subtract
	// from inclusive upstream counts. Never change the billing summary.
	if inclusive && read >= 0 && write >= 0 && input >= read && input-read >= write {
		input -= read + write
	}
	b.op.InputTokens = max(input, 0)
	b.op.OutputTokens = max(output, 0)
	b.op.Images = max(images, 0)
	if read >= 0 {
		b.metrics.CacheRead = &read
	}
	if write >= 0 {
		b.metrics.CacheWrite = &write
	}
	if fixed {
		b.metrics.Mode = "fixed"
	}
}
func (b *riverBilling) Settle(actual int) error {
	if actual <= 0 {
		return b.finish("review", 0)
	}
	return b.finish("settle", actual)
}
func (b *riverBilling) Refund(c *gin.Context) {
	action := "release"
	if c == nil || c.Writer.Written() || c.Request == nil || c.Request.Context().Err() != nil || c.GetBool(RiverReviewKey) {
		action = "review"
	}
	if err := b.finish(action, 0); err != nil {
		common.SysError(common.LogText("reseller finalization requires reconciliation"))
	}
}
