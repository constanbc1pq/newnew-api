package service

import (
	"context"
	"fmt"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

func DeliverRiverTransfer(ctx context.Context, x model.RiverTransfer) string {
	if x.Status != "pending" {
		return x.Status
	}
	_, reply, err := RiverConsole(ctx, RiverCommand{Agency: x.Agency, Action: map[string]any{"Op": "walletSettle", "ID": x.Operation, "UserID": x.Owner, "Amount": x.Amount, "Enabled": x.Automatic, "Threshold": x.Threshold, "Note": x.Reason}})
	if err != nil || model.FinishRiverTransfer(x, reply.WalletStatus) != nil {
		common.SysError(common.LogText("Wallet delivery pending retry"))
		return "pending"
	}
	return reply.WalletStatus
}
func StartRiverWallet() {
	if !RiverEnabled() {
		return
	}
	go func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for now := range ticker.C {
			ctx, cancel := context.WithTimeout(context.Background(), 50*time.Second)
			if err := processRiverWallet(ctx, now.UTC()); err != nil {
				common.SysError(common.LogText("Wallet reconciliation interrupted"))
			}
			cancel()
		}
	}()
}
func processRiverWallet(ctx context.Context, now time.Time) error {
	var pending []model.RiverTransfer
	db := model.DB.WithContext(ctx)
	if err := db.Where("status=?", "pending").Order("created").Limit(100).Find(&pending).Error; err != nil {
		return err
	}
	for _, x := range pending {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		DeliverRiverTransfer(ctx, x)
	}
	if common.BatchUpdateEnabled {
		return nil
	}
	var rules []model.RiverAllowance
	if err := db.Where("auto=?", true).Find(&rules).Error; err != nil {
		return err
	}
	for _, r := range rules {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if r.Amount <= 0 || r.Amount > r.Daily {
			continue
		}
		_, state, err := RiverConsole(ctx, RiverCommand{Agency: r.Agency, UserID: r.Owner, Action: map[string]string{"Op": "walletState"}})
		if err != nil || state.AgencyID != r.Agency || state.WalletOwner != r.Owner || state.WalletAvailable >= r.Threshold {
			continue
		}
		id := fmt.Sprintf("auto-%d-%d-%s", r.Owner, r.Agency, now.Format("20060102"))
		x, err := model.ApplyRiverWallet(model.RiverTransfer{Operation: id, Owner: r.Owner, Actor: r.Owner, Agency: r.Agency, Kind: "walletTransfer", Automatic: true, Threshold: r.Threshold, Amount: r.Amount, Daily: r.Daily, Reason: "Automatic refill"})
		if err == nil {
			DeliverRiverTransfer(ctx, x)
		}
	}
	return nil
}
