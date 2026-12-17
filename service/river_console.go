package service

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
)

type RiverCommand struct {
	Invite                  string
	TokenIDs                []int
	Masks                   []string
	UserID, TokenID         int
	CustomerUserID          int  `json:"FactoryID"`
	IncludeRoute            bool `json:",omitempty"`
	Admin, Review           bool
	Agency, Before          int64
	Fingerprint, Mask, Host string
	Action                  any
}

type RiverReply struct {
	WalletOwner                              int
	WalletStatus                             string
	AgencyID, WalletAvailable                int64
	InviteRole, InviteAgency, InviteCustomer string
	Actor                                    struct {
		Role   string
		Agency int64
	} `json:"actor"`
	CustomerUserID         int `json:"factory"`
	Previous               int
	Bound, Replayed, Ready bool
	Error                  string
}

func RiverEnabled() bool { return os.Getenv("RESELLER_INTERNAL_URL") != "" }

var riverConsoleClient = &http.Client{Timeout: 20 * time.Second, CheckRedirect: riverClient.CheckRedirect}

func RiverRequest(ctx context.Context, path string, data []byte, signature, host string) ([]byte, int, error) {
	secret := os.Getenv("RESELLER_INTERNAL_SECRET")
	if !RiverEnabled() || len(secret) < 32 {
		return nil, 0, errRiverDenied
	}
	base := strings.TrimRight(os.Getenv("RESELLER_INTERNAL_URL"), "/")
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+path, bytes.NewReader(data))
	if err != nil {
		return nil, 0, errRiverDenied
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+secret)
	if signature != "" {
		req.Header.Set("Stripe-Signature", signature)
		req.Host = host
	}
	res, err := riverConsoleClient.Do(req)
	if err != nil {
		return nil, 0, errRiverDenied
	}
	defer res.Body.Close()
	const maxSize = 8 << 20
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxSize+1))
	if err != nil || len(raw) > maxSize {
		return nil, 0, errRiverDenied
	}
	return raw, res.StatusCode, nil
}

func RiverConsole(ctx context.Context, cmd RiverCommand) (json.RawMessage, RiverReply, error) {
	var reply RiverReply
	body, err := common.Marshal(cmd)
	if err != nil {
		return nil, reply, err
	}
	raw, status, err := RiverRequest(ctx, "/internal/console", body, "", "")
	if err != nil || common.Unmarshal(raw, &reply) != nil {
		return nil, reply, errRiverDenied
	}
	if status != http.StatusOK || reply.Error != "" {
		switch reply.Error {
		case "Access denied", "Invalid input", "Conflicting operation", "Insufficient balance", "Concurrency limit reached", "Domain verification failed", "Payment provider unavailable":
			return nil, reply, errors.New(reply.Error)
		}
		return nil, reply, errRiverDenied
	}
	return raw, reply, nil
}

func AuthenticateRiverToken(userID, tokenID int) (RiverIdentity, error) {
	var identity RiverIdentity
	err := riverCall(riverOperation{Op: "native", UserID: userID, TokenID: tokenID}, &identity)
	if err != nil || identity.Agency <= 0 || identity.Key == "" || identity.Customer == "" || identity.Version == "" || identity.Group == "" || len(identity.Models) == 0 {
		return identity, errRiverDenied
	}
	return identity, nil
}
