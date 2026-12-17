package controller

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestRiverUserDirectoryAndProtection(t *testing.T) {
	db := setupManageUserTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Token{}))
	for i := 1; i <= 3; i++ {
		u := model.User{Id: i, AffCode: fmt.Sprintf("code%d", i), Username: fmt.Sprintf("partner%d", i), Role: common.RoleCommonUser, Status: common.UserStatusEnabled, Group: "default"}
		require.NoError(t, db.Create(&u).Error)
	}
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd struct {
			Admin  bool
			UserID int
			Action struct{ Op string }
		}
		if common.DecodeJson(r.Body, &cmd) != nil {
			w.WriteHeader(400)
			return
		}
		switch {
		case cmd.Admin && cmd.UserID == 99 && cmd.Action.Op == "userDirectory":
			fmt.Fprint(w, `{"members":[{"UserID":1,"Role":"owner","Agency":5},{"UserID":2,"Role":"finance","Agency":5},{"UserID":3,"Role":"owner","Agency":6}]}`)
		case cmd.Action.Op == "accountLinked" && cmd.UserID == 1:
			fmt.Fprint(w, `{"Linked":true}`)
		default:
			w.WriteHeader(503)
		}
	}))
	defer backend.Close()
	t.Setenv("RESELLER_INTERNAL_URL", backend.URL)
	t.Setenv("RESELLER_INTERNAL_SECRET", strings.Repeat("s", 32))
	for _, role := range []string{"owner", "staff", "direct"} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("GET", "/api/user/search?page_size=1&role="+role, nil)
		c.Set("role", common.RoleAdminUser)
		c.Set("id", 99)
		SearchUsers(c)
		var reply struct {
			Success bool
			Data    struct {
				Total int
				Items []struct {
					River *riverMembership `json:"river"`
				}
			}
		}
		require.NoError(t, common.Unmarshal(w.Body.Bytes(), &reply))
		require.True(t, reply.Success, w.Body.String())
		require.Equal(t, map[string]int{"owner": 2, "staff": 1, "direct": 0}[role], reply.Data.Total)
		if role != "direct" {
			require.Len(t, reply.Data.Items, 1)
			require.NotNil(t, reply.Data.Items[0].River)
		}
	}
	for _, action := range []string{"delete", "promote"} {
		for id := 1; id <= 2; id++ {
			w := performManageUserRequest(t, fmt.Sprintf(`{"id":%d,"action":"%s"}`, id, action))
			require.Contains(t, w.Body.String(), map[int]string{1: "Resolve reseller membership", 2: "Service unavailable"}[id])
		}
	}
	// Both generations must remain isolated from direct accounts.
	for n, group := range []string{"river_customer", "river_factory", "default"} {
		user := model.User{Id: 100 + n, Username: "user_" + group, AffCode: common.GetUUID(), Status: common.UserStatusEnabled, Role: common.RoleCommonUser, Group: group}

		require.NoError(t, db.Create(&user).Error)
		token, delivered, err := model.PrepareRiverToken(user.Id)
		if group == "default" {
			require.Error(t, err)
			continue
		}
		require.NoError(t, err)
		if group == "river_factory" {
			require.NoError(t, db.Model(token).Update("group", group).Error)
		}
		raw := strings.TrimPrefix(delivered, "sk-")
		_, err = model.RiverToken(raw)
		require.Error(t, err)
		require.NoError(t, model.ActivateRiverTokens([]*model.Token{token}, 0))
		_, err = model.RiverToken(raw)
		require.NoError(t, err)
		require.Error(t, model.ActivateRiverTokens([]*model.Token{token}, 0))
	}
	release, ok, err := service.AcquireRiverUserLock(1)
	require.NoError(t, err)
	require.True(t, ok)
	defer release()
	require.Contains(t, performManageUserRequest(t, `{"id":1,"action":"disable"}`).Body.String(), "Conflicting operation")

	for i := 0; i < 2; i++ {
		require.NoError(t, db.AutoMigrate(&model.RiverAllowance{}, &model.RiverTransfer{}))
	}
	require.NoError(t, db.Model(&model.User{}).Where("id=?", 2).UpdateColumn("quota", 5000000).Error)
	request := model.RiverTransfer{Operation: "transfer-1", Kind: "walletTransfer", Agency: 5, Actor: 2, Owner: 2, Amount: 2000000}
	_, errWallet := model.ApplyRiverWallet(request)
	require.Error(t, errWallet)
	_, errWallet = model.ApplyRiverWallet(model.RiverTransfer{Operation: "grant-123", Kind: "walletAuthorize", Agency: 5, Actor: 99, Owner: 2, Amount: 4000000, Source: "wire-123", Reason: "Verified"})
	require.NoError(t, errWallet)
	transfer, errWallet := model.ApplyRiverWallet(request)
	require.NoError(t, errWallet)
	_, errWallet = model.ApplyRiverWallet(request)
	require.NoError(t, errWallet)
	wallet, errWallet := model.RiverWallet(2, 5)
	require.NoError(t, errWallet)
	require.EqualValues(t, 8000000, wallet.Personal)
	require.EqualValues(t, 2000000, wallet.Transferable)
	require.NoError(t, model.FinishRiverTransfer(transfer, "returned"))
	require.NoError(t, model.FinishRiverTransfer(transfer, "returned"))
	require.Error(t, model.FinishRiverTransfer(transfer, "paid"))
	wallet, errWallet = model.RiverWallet(2, 5)
	require.NoError(t, errWallet)
	require.EqualValues(t, 10000000, wallet.Personal)
	require.EqualValues(t, 4000000, wallet.Transferable)
}
