package controller

import (
	"math"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/helper"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/billing_setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
)

type riverPriceView struct {
	InternalGroup string
	Agency        struct {
		ID, Wholesale int64
		Models        []string
		Rates         map[string]int64
	}
}

// Only the owner's server-projected view can supply the group and wholesale terms.
// Never forward the preview request as an action to the ledger.
func riverRetailPreview(c *gin.Context, cmd service.RiverCommand, selected []string) {
	if cmd.Agency <= 0 || len(selected) > 256 {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	cmd.Action = gin.H{"Op": "view"}
	cmd.IncludeRoute, cmd.Before = true, 0
	raw, reply, err := service.RiverConsole(c.Request.Context(), cmd)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	var view riverPriceView
	if reply.Actor.Role != "owner" || reply.Actor.Agency != cmd.Agency || common.Unmarshal(raw, &view) != nil || view.Agency.ID != cmd.Agency || view.Agency.Wholesale <= 0 || view.InternalGroup == "" {
		common.ApiErrorT(c, "Access denied")
		return
	}
	if len(selected) == 0 {
		selected = view.Agency.Models
	}
	for _, name := range selected {
		if !slices.Contains(view.Agency.Models, name) {
			common.ApiErrorT(c, "Access denied")
			return
		}
	}
	endpoints, err := distributionCapabilities(view.InternalGroup, selected)
	if err != nil {
		common.ApiErrorT(c, "Service unavailable")
		return
	}
	group, ok := ratio_setting.GetGroupGroupRatio(view.InternalGroup, view.InternalGroup)
	if !ok {
		group = ratio_setting.GetGroupRatio(view.InternalGroup)
	}
	rows := make([]gin.H, 0, len(selected))
	for _, name := range selected {
		row := gin.H{"name": name}
		rows = append(rows, row)
		if len(endpoints[name]) == 0 {
			row["unavailable"] = true
			continue
		}
		rate, ok := view.Agency.Rates[name]
		if !ok {
			rate = view.Agency.Wholesale
		}
		factor := group * float64(rate) / 10000
		if factor < 0 || math.IsNaN(factor) || math.IsInf(factor, 0) || rate <= 0 {
			continue
		}
		row["factor"] = factor
		riverPriceTerms(row, helper.ResolveBillingModelName(name))
	}
	common.ApiSuccess(c, gin.H{"exchange": operation_setting.USDExchangeRate, "rows": rows})
}

// Use the same model precedence and USD units as the relay. The UI's shared
// pricing parser expands expression tiers without executing user expressions.
func riverPriceTerms(row gin.H, name string) {
	if billing_setting.GetBillingMode(name) == billing_setting.BillingModeTieredExpr {
		if expr, ok := billing_setting.GetBillingExpr(name); ok {
			row["expression"] = strings.TrimSpace(expr)
		}
		return
	}
	if price, ok := ratio_setting.GetModelPrice(name, false); ok {
		row["fixedPrice"] = price
		return
	}
	ratio, ok, _ := ratio_setting.GetModelRatio(name)
	if !ok || common.QuotaPerUnit <= 0 {
		return
	}
	base := ratio * 1_000_000 / common.QuotaPerUnit
	read, _ := ratio_setting.GetCacheRatio(name)
	prices := map[string]float64{"inputPrice": base, "outputPrice": base * ratio_setting.GetCompletionRatio(name), "cacheReadPrice": base * read}
	write, configured := ratio_setting.GetCreateCacheRatio(name)
	values := model.PricingValues{}
	if configured {
		values["CreateCacheRatio"] = write
	}
	mode := model.ResolveCacheWriteMode(name, values)
	if mode != model.CacheWriteNone {
		prices["cacheCreatePrice"] = base * write
	}
	switch mode {
	case model.CacheWriteClaudeTTL:
		prices["cacheCreate1hPrice"] = base * write * 6 / 3.75
	case model.CacheWriteOpenAITTL:
		prices["cacheCreate12hPrice"] = base * write * 2
	}
	row["prices"] = prices
}
