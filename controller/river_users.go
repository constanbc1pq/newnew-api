package controller

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

type riverMembership struct {
	Available                                                 *int64 `json:"Available,omitempty"`
	UserID                                                    int
	Agency                                                    int64
	Role, Name, State, CustomerID, CustomerName, AccountState string
	Enabled, Pending                                          bool
}

type riverUserRow struct {
	*model.User
	River *riverMembership `json:"river,omitempty"`
}

func riverDirectory(ctx context.Context, actor int, ids []int) (map[int]*riverMembership, error) {
	members := make(map[int]*riverMembership)
	for batch := range slices.Chunk(ids, 500) {
		raw, _, err := service.RiverConsole(ctx, service.RiverCommand{UserID: actor, Admin: true, Action: gin.H{"Op": "userDirectory", "Candidates": batch}})
		var out struct{ Members []*riverMembership }
		if err != nil || common.Unmarshal(raw, &out) != nil || out.Members == nil {
			return nil, errors.New("Service unavailable")
		}
		for _, m := range out.Members {
			if m == nil || m.Agency < 1 || m.Role == "" || !slices.Contains(batch, m.UserID) {
				return nil, errors.New("Invalid response")
			}
			members[m.UserID] = m
		}
	}
	return members, nil
}

func riverRows(ctx context.Context, actor int, users []*model.User) ([]riverUserRow, error) {
	ids := make([]int, 0, len(users))
	for _, u := range users {
		if u.Role == common.RoleCommonUser {
			ids = append(ids, u.Id)
		}
	}
	members, err := riverDirectory(ctx, actor, ids)
	if err != nil {
		return nil, err
	}
	rows := make([]riverUserRow, 0, len(users))
	for _, u := range users {
		rows = append(rows, riverUserRow{u, members[u.Id]})
	}
	return rows, nil
}

func writeUserPage(c *gin.Context, page *common.PageInfo, users []*model.User, total int64) {
	page.SetTotal(int(total))
	page.SetItems(users)
	if service.RiverEnabled() && c.GetInt("role") >= common.RoleAdminUser {
		rows, err := riverRows(c.Request.Context(), c.GetInt("id"), users)
		if err != nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		page.SetItems(rows)
	}
	common.ApiSuccess(c, page)
}

func SearchUsersWithRiver(c *gin.Context) {
	if !service.RiverEnabled() || c.Query("keyword") == "" || c.Query("role") != "" {
		SearchUsers(c)
		return
	}
	var status *int
	if n, err := strconv.Atoi(c.Query("status")); err == nil {
		status = &n
	}
	searchRiverUsers(c, common.GetPageQuery(c), "all", c.Query("keyword"), c.Query("group"), status, model.NewUserSortOptions(c.Query("sort_by"), c.Query("sort_order")))
}

func (row riverUserRow) matches(role string) bool {
	if role == "all" {
		return true
	}
	m := row.River
	if role == "direct" {
		return m == nil && !model.IsRiverCustomerGroup(row.Group)
	}
	if m == nil {
		return false
	}
	switch role {
	case "staff":
		return slices.Contains([]string{"sales", "support", "finance"}, m.Role)
	case "inactive", "active", "unconfirmed", "disabled":
		return m.AccountState == role || role == "unconfirmed" && m.AccountState == "pending"
	case "pending":
		return m.Pending
	default:
		return m.Role == role
	}
}

// Apply the cross-service filter before pagination. Read bounded batches in
// native sort order and retain only the requested page, never a full export.
func searchRiverUsers(c *gin.Context, page *common.PageInfo, role, keyword, group string, status *int, sort model.UserSortOptions) {
	if !service.RiverEnabled() || c.GetInt("role") < common.RoleAdminUser || !slices.Contains([]string{"direct", "owner", "staff", "customer", "pending", "all", "inactive", "active", "unconfirmed", "disabled"}, role) {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 15*time.Second)
	defer cancel()
	native := common.RoleCommonUser
	filter := &native
	if role == "all" {
		filter = nil
	}
	selected := []riverUserRow{}
	count := 0
	const size = 500
	for start := 0; ; start += size {
		if ctx.Err() != nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		users, total, err := model.SearchUsers("", group, filter, status, start, size, sort)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		rows, err := riverRows(ctx, c.GetInt("id"), users)
		if err != nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		for _, row := range rows {
			if !row.matches(role) {
				continue
			}
			if keyword != "" {
				fields := []string{row.Username, row.DisplayName, row.Email}
				if row.River != nil {
					fields = append(fields, row.River.Name, row.River.CustomerName)
				}
				if strconv.Itoa(row.Id) != keyword && !slices.ContainsFunc(fields, func(v string) bool { return strings.Contains(strings.ToLower(v), strings.ToLower(keyword)) }) {
					continue
				}
			}
			if count >= page.GetStartIdx() && len(selected) < page.GetPageSize() {
				selected = append(selected, row)
			}
			count++
		}
		if len(users) < size || int64(start+size) >= total {
			break
		}
	}
	page.SetTotal(count)
	page.SetItems(selected)
	common.ApiSuccess(c, page)
}

// Serialize new bindings against native account mutations across gateway nodes.
func lockRiverUser(c *gin.Context, id int, checkLinked bool) func() {
	if !service.RiverEnabled() {
		return func() {}
	}
	if id <= 0 {
		common.ApiErrorT(c, "Invalid input")
		return nil
	}
	release, ok, err := service.AcquireRiverUserLock(id)
	if err != nil || !ok {
		common.ApiErrorT(c, "Conflicting operation")
		return nil
	}
	if checkLinked {
		// Use an internal eligibility check, including for self-service deletion.
		raw, _, err := service.RiverConsole(c.Request.Context(), service.RiverCommand{UserID: id, Action: gin.H{"Op": "accountLinked"}})
		var response struct{ Linked *bool }
		if err != nil || common.Unmarshal(raw, &response) != nil || response.Linked == nil {
			release()
			common.ApiErrorT(c, "Service unavailable")
			return nil
		}
		if *response.Linked || !model.RiverDirectAccount(id) {
			release()
			common.ApiErrorT(c, "Resolve reseller membership before deleting or promoting this account.")
			return nil
		}
	}
	return release
}
