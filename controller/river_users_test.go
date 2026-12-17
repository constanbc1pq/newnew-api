package controller

import (
	"crypto/sha256"
	"fmt"
	"github.com/alicebob/miniredis/v2"
	"github.com/go-redis/redis/v8"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestRiverUserDirectoryAndProtection(t *testing.T) {
	db := setupManageUserTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Token{}))
	for i := 1; i <= 4; i++ {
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
			fmt.Fprint(w, `{"members":[{"UserID":1,"Role":"owner","Agency":5},{"UserID":2,"Role":"finance","Agency":5},{"UserID":3,"Role":"owner","Agency":6},{"UserID":4,"Role":"customer","Agency":5,"Name":"partner-A","CustomerName":"client-01","AccountState":"inactive"}]}`)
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
	for _, query := range []string{"keyword=client-01", "keyword=partner-A&role=inactive"} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("GET", "/api/user/search?"+query, nil)
		c.Set("role", common.RoleAdminUser)
		c.Set("id", 99)
		SearchUsersWithRiver(c)
		require.Contains(t, w.Body.String(), "client-01")
		require.NotContains(t, w.Body.String(), "partner1")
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

func TestRiverRetailPreviewRejectsCrossAgencyAndHiddenPrices(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd struct {
			IncludeRoute bool
			Action       struct{ Op string }
			UserID       int
		}
		if common.DecodeJson(r.Body, &cmd) != nil || !cmd.IncludeRoute || cmd.Action.Op != "view" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		role := "owner"
		if cmd.UserID == 9 {
			role = "sales"
		}
		fmt.Fprintf(w, `{"actor":{"Role":"%s","Agency":2},"internalGroup":"private","agency":{"ID":2,"Wholesale":10000,"Models":["allowed"]}}`, role)
	}))
	defer backend.Close()
	t.Setenv("RESELLER_INTERNAL_URL", backend.URL)
	t.Setenv("RESELLER_INTERNAL_SECRET", strings.Repeat("s", 32))
	for _, cmd := range []service.RiverCommand{{UserID: 5, Agency: 3}, {UserID: 9, Agency: 2}, {UserID: 5, Agency: 2}} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPost, "/api/river/console", nil)
		model := "allowed"
		if cmd.Agency == 2 && cmd.UserID == 5 {
			model = "hidden"
		}
		riverRetailPreview(c, cmd, []string{model})
		require.Contains(t, w.Body.String(), "Access denied")
		require.NotContains(t, w.Body.String(), "private")
	}
}

func TestRiverRetailPreviewUsesModelOverrideAndFiltersSelection(t *testing.T) {
	db := setupManageUserTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Ability{}))
	ch := model.Channel{Id: 1, Type: 1, Status: common.ChannelStatusEnabled, Name: "fixture"}
	require.NoError(t, db.Create(&ch).Error)
	require.NoError(t, db.Create(&model.Ability{Group: "default", Model: "gpt-6-astra", ChannelId: 1, Enabled: true}).Error)
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"actor":{"Role":"owner","Agency":2},"internalGroup":"default","agency":{"ID":2,"Wholesale":8000,"Models":["gpt-6-astra","inactive"],"Rates":{"gpt-6-astra":5000}}}`)
	}))
	defer backend.Close()
	t.Setenv("RESELLER_INTERNAL_URL", backend.URL)
	t.Setenv("RESELLER_INTERNAL_SECRET", strings.Repeat("s", 32))
	for _, selection := range [][]string{nil, {"gpt-6-astra"}} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPost, "/api/river/console", nil)
		riverRetailPreview(c, service.RiverCommand{UserID: 5, Agency: 2}, selection)
		var reply struct {
			Success bool
			Data    struct {
				Rows []struct {
					Name, Expression string
					Factor           float64
					Unavailable      bool
				}
			}
		}
		require.NoError(t, common.Unmarshal(w.Body.Bytes(), &reply))
		require.True(t, reply.Success)
		rows := reply.Data.Rows
		if selection == nil {
			require.Len(t, rows, 2)
			require.True(t, rows[1].Unavailable)
		} else {
			require.Len(t, rows, 1)
		}
		require.Equal(t, "gpt-6-astra", rows[0].Name)
		require.Equal(t, 0.5, rows[0].Factor)
		require.Contains(t, rows[0].Expression, "tier(")
		require.NotContains(t, w.Body.String(), "internalGroup")
	}
}

func TestRiverAccountActivationAndAssets(t *testing.T) {
	db := setupManageUserTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Token{}, &model.RiverCustomerGuard{}, &model.UserSubscription{}, &model.TopUp{}, &model.SubscriptionOrder{}))
	uid, err := model.CreateRiverCustomer("registered", "Customer label")
	require.NoError(t, err)
	_, dupErr := model.CreateRiverCustomer("Registered", "Different label")
	require.ErrorIs(t, dupErr, model.ErrRiverLoginTaken)
	require.Error(t, model.ActivateRiverAccount(uid, "different", "activation@example.org", common.GetUUID(), func() error { t.Fatal("Renamed managed account"); return nil }))
	token, _, err := model.PrepareRiverToken(uid)
	require.NoError(t, err)
	require.NoError(t, model.ActivateRiverTokens([]*model.Token{token}, 0))
	activate := func(consume func() error) error {
		return model.ActivateRiverAccount(uid, "registered", "activation@example.org", common.GetUUID(), consume)
	}
	require.Error(t, activate(func() error { return fmt.Errorf("expired") }))
	require.True(t, model.RiverDirectAccount(uid))
	require.NoError(t, activate(func() error { return nil }))
	require.Error(t, activate(func() error { t.Fatal("Duplicate activation reached commit"); return nil }))
	actual, err := model.GetUserById(uid, false)
	require.NoError(t, err)
	require.Equal(t, "registered", actual.Username)
	require.Equal(t, "Customer label", actual.DisplayName)
	require.Equal(t, "activation@example.org", actual.Email)
	require.False(t, model.RiverDirectAccount(uid))
	require.True(t, model.RiverTokenOwner(uid, actual.Group))
	require.NoError(t, db.First(&model.Token{}, "user_id=? AND id=? AND status=?", uid, token.Id, common.TokenStatusEnabled).Error)
	other := model.User{Username: "another", AffCode: common.GetUUID(), Status: common.UserStatusEnabled, Role: common.RoleCommonUser, Group: "default", Quota: 10}
	require.NoError(t, db.Create(&other).Error)
	require.ErrorIs(t, model.GuardRiverClaim(other.Id, common.GetUUID()), model.ErrRiverAssets)
	require.NoError(t, db.Model(&other).Update("quota", 0).Error)
	require.NoError(t, model.GuardRiverClaim(other.Id, common.GetUUID()))
	_, _, err = model.PrepareRiverToken(other.Id)
	require.NoError(t, err)
}

func TestRiverEmailCodeSingleUse(t *testing.T) {
	server := miniredis.RunT(t)
	original, enabled := common.RDB, common.RedisEnabled
	common.RDB = redis.NewClient(&redis.Options{Addr: server.Addr()})
	common.RedisEnabled = true
	t.Cleanup(func() { common.RDB.Close(); common.RDB, common.RedisEnabled = original, enabled })
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodPost, "/api/river/activate", nil)
	invite := common.GetUUID()
	email := "first@example.org"
	code := "12345678"
	key := fmt.Sprintf("river:otp:%x", sha256.Sum256([]byte(invite+"\n"+email)))
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(invite+"\n"+email+"\n"+code)))
	require.NoError(t, server.Set(key, hash))
	require.Error(t, riverActivationCode(c, invite, "other@example.org", code, false))
	require.Error(t, riverActivationCode(c, invite, email, "88888888", false))
	require.NoError(t, riverActivationCode(c, invite, email, code, false))
	require.Error(t, riverActivationCode(c, invite, email, code, false))
	require.NoError(t, server.Set(key, hash))
	server.SetTTL(key, time.Minute)
	server.FastForward(2 * time.Minute)
	require.Error(t, riverActivationCode(c, invite, email, code, false))
}

func TestRiverActivationHTTP(t *testing.T) {
	db := setupManageUserTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.RiverCustomerGuard{}))
	uid, err := model.CreateRiverCustomer("newclient", "Test account")
	require.NoError(t, err)
	redisServer := miniredis.RunT(t)
	original, enabled := common.RDB, common.RedisEnabled
	common.RDB = redis.NewClient(&redis.Options{Addr: redisServer.Addr()})
	common.RedisEnabled = true
	t.Cleanup(func() { common.RDB.Close(); common.RDB, common.RedisEnabled = original, enabled })
	invite := strings.Repeat("a", 64)
	email := "test@example.org"
	code := "00412349"
	binding := fmt.Sprintf("%x", sha256.Sum256([]byte(invite+"\n"+email)))
	key := "river:otp:" + binding
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(invite+"\n"+email+"\n"+code)))
	require.NoError(t, redisServer.Set(key, hash))
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var cmd struct {
			Host, Invite, Fingerprint string
			UID                       int `json:"FactoryID"`
			Action                    struct{ Op string }
		}
		if common.DecodeJson(r.Body, &cmd) != nil || cmd.Host != "portal.invalid" || cmd.Invite != invite || cmd.Fingerprint != binding {
			w.WriteHeader(400)
			return
		}
		if cmd.Action.Op == "activationInfo" {
			fmt.Fprintf(w, `{"factory":%d}`, uid)
			return
		}
		if cmd.Action.Op == "activateCustomer" && cmd.UID == uid {
			fmt.Fprint(w, `{"replayed":true}`)
			return
		}
		w.WriteHeader(403)
	}))
	defer backend.Close()
	t.Setenv("RESELLER_INTERNAL_URL", backend.URL)
	t.Setenv("RESELLER_INTERNAL_SECRET", strings.Repeat("s", 32))
	body, err := common.Marshal(gin.H{"Step": "activate", "Email": email, "Invite": invite, "Code": code, "Consent": true, "Password": common.GetUUID()})
	require.NoError(t, err)
	submit := func(origin string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("POST", "https://portal.invalid/api/river/activate", strings.NewReader(string(body)))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Request.Header.Set("Origin", origin)
		c.Request.Header.Set("X-River-Console", "1")
		RiverActivate(c)
		return w
	}
	require.Equal(t, 403, submit("https://other.invalid").Code)
	require.Contains(t, submit("https://portal.invalid").Body.String(), `"success":true`)
	require.NoError(t, redisServer.Set(key, hash))
	require.Contains(t, submit("https://portal.invalid").Body.String(), `"success":false`)
}
