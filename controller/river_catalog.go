package controller

import (
	"regexp"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
)

var partnerGroup = regexp.MustCompile(`^[a-zA-Z0-9_.-]{1,64}$`)

type riverRoute struct {
	Group  string
	Models []string
}

// Use live channel state for both the picker and the final write. The pricing
// cache can lag behind a disabled channel, so it cannot authorize a route.
func riverRoutes() ([]riverRoute, error) {
	abilities, err := model.GetAllEnableAbilityWithChannels()
	if err != nil {
		return nil, err
	}
	channels, err := model.GetAllChannels(0, -1, false, true)
	if err != nil {
		return nil, err
	}
	enabled := make(map[int]bool, len(channels))
	for _, ch := range channels {
		enabled[ch.Id] = ch.Status == common.ChannelStatusEnabled
	}
	groups := map[string][]string{}
	for _, a := range abilities {
		if !enabled[a.ChannelId] || a.Group == "auto" || model.IsRiverCustomerGroup(a.Group) || !partnerGroup.MatchString(a.Group) || !ratio_setting.ContainsGroupRatio(a.Group) || a.Model == "" || len(a.Model) > 160 || strings.ContainsAny(a.Model, ", \n\r\t") {
			continue
		}
		groups[a.Group] = append(groups[a.Group], a.Model)
	}
	routes := make([]riverRoute, 0, len(groups))
	for group, names := range groups {
		slices.Sort(names)
		routes = append(routes, riverRoute{Group: group, Models: slices.Compact(names)})
	}
	slices.SortFunc(routes, func(a, b riverRoute) int { return strings.Compare(a.Group, b.Group) })
	return routes, nil
}

func validRiverSelection(routes []riverRoute, x riverAction) bool {
	if len(x.Models) == 0 || len(x.Models) > 256 {
		return false
	}
	for _, r := range routes {
		if r.Group != x.Group {
			continue
		}
		seen := map[string]bool{}
		for _, name := range x.Models {
			if _, ok := slices.BinarySearch(r.Models, name); !ok || seen[name] {
				return false
			}
			seen[name] = true
		}
		return true
	}
	return false
}

func riverCatalog(c *gin.Context) {
	routes, err := riverRoutes()
	if err != nil {
		common.ApiErrorT(c, "Service unavailable")
		return
	}
	tiered := []string{}
	for _, m := range model.GetPricing() {
		if m.BillingMode == "tiered_expr" || m.BillingExpr != "" || len(m.BillingPluginVariants) > 0 {
			tiered = append(tiered, m.ModelName)
		}
	}
	common.ApiSuccess(c, gin.H{"routes": routes, "tiered": tiered, "stripe": isStripeWebhookEnabled()})
}

func riverCandidates(c *gin.Context, cmd service.RiverCommand, x riverAction) {
	const size = 40
	term := strings.TrimSpace(x.Search)
	if len(term) > 150 || x.UserID < 0 || x.Offset < 0 || x.Offset > 1000000 {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	role, status := common.RoleCommonUser, common.UserStatusEnabled
	users := []*model.User{}
	var total int64
	if x.UserID > 0 {
		u, err := model.GetUserById(x.UserID, false)
		if err != nil {
			common.ApiErrorT(c, "This account is unavailable")
			return
		}
		users = append(users, u)
	} else {
		var err error
		users, total, err = model.SearchUsers(term, "", &role, &status, x.Offset, size)
		if err != nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
	}
	ids := []int{}
	for _, u := range users {
		if !model.IsRiverCustomerGroup(u.Group) && u.Status == status && u.Role == role && u.Id != cmd.UserID {
			ids = append(ids, u.Id)
		}
	}
	cmd.Action = gin.H{"Op": "eligibleUsers", "Candidates": ids}
	raw, _, err := service.RiverConsole(c.Request.Context(), cmd)
	var response struct{ Eligible []int }
	if err != nil || common.Unmarshal(raw, &response) != nil || response.Eligible == nil {
		common.ApiErrorT(c, "Service unavailable")
		return
	}
	list := []gin.H{}
	for _, u := range users {
		if slices.Contains(response.Eligible, u.Id) && model.RiverDirectAccount(u.Id) {
			list = append(list, gin.H{"id": u.Id, "username": u.Username, "name": u.DisplayName, "email": u.Email})
		}
	}
	common.ApiSuccess(c, gin.H{"users": list, "more": int64(x.Offset+size) < total})
}

func distributionCapabilities(group string, names []string) (map[string][]string, error) {
	result := map[string][]string{}
	if len(names) == 0 {
		return result, nil
	}
	abilities, err := model.GetAllEnableAbilityWithChannels()
	if err != nil {
		return nil, err
	}
	seen := map[int]*model.Channel{}
	for _, a := range abilities {
		if a.Group != group || !slices.Contains(names, a.Model) {
			continue
		}
		ch := seen[a.ChannelId]
		if ch == nil {
			ch, err = model.GetChannelById(a.ChannelId, false)
			if err != nil {
				return nil, err
			}
			seen[a.ChannelId] = ch
		}
		if ch.Status != common.ChannelStatusEnabled {
			continue
		}
		for path := range model.DistributionEndpoints {
			if ch.SupportsDistributionPath(a.Model, path) && !slices.Contains(result[a.Model], path) {
				result[a.Model] = append(result[a.Model], path)
			}
		}
		slices.Sort(result[a.Model])
	}
	return result, nil
}
