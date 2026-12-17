package controller

import (
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

func riverWalletAction(c *gin.Context, cmd service.RiverCommand, x riverAction) {
	if (x.Op == "walletAuthorize") != cmd.Admin || strings.HasPrefix(x.ID, "auto-") {
		common.ApiErrorT(c, "Access denied")
		return
	}
	cmd.Action = gin.H{"Op": "walletState"}
	_, s, err := service.RiverConsole(c.Request.Context(), cmd)
	if err != nil || s.WalletOwner < 1 || s.AgencyID != cmd.Agency || !cmd.Admin && s.WalletOwner != cmd.UserID {
		common.ApiErrorT(c, "Access denied")
		return
	}
	op, err := model.ApplyRiverWallet(model.RiverTransfer{Operation: x.ID, Actor: cmd.UserID, Owner: s.WalletOwner, Agency: s.AgencyID, Kind: x.Op, Reason: x.Note, Amount: x.Amount, Threshold: x.Threshold, Daily: x.Daily, Source: x.Reference, Automatic: x.Op == "walletAuto" && x.Enabled})
	if err != nil {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	common.ApiSuccess(c, gin.H{"status": service.DeliverRiverTransfer(c.Request.Context(), op)})
}
