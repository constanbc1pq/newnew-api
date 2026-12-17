package middleware

import (
	"crypto/sha256"
	"encoding/binary"
	"github.com/QuantumNous/new-api/dto"
	"net"
	"net/http"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

// Negative IDs keep external principals outside the native account namespace.
func riverPrincipalID(id string) int {
	hash := sha256.Sum256([]byte(id))
	return -1 - int(binary.BigEndian.Uint64(hash[:8])&0x1fffffffffffff)
}
func distributionRequest(c *gin.Context) bool {
	path := c.Request.URL.Path
	if c.Query("key") != "" {
		return false
	}
	if c.Request.Method == http.MethodGet && path == "/v1/models" {
		return true
	}
	if _, ok := model.DistributionEndpoints[path]; !ok || (c.Request.Method != http.MethodPost && !(c.Request.Method == http.MethodGet && path == "/v1/responses")) {
		return false
	}
	service.GetChannelConstraints(c).AddFilter(dto.ChannelFilter{Kind: dto.FilterDistribution, RequestPath: path})
	return true
}
func riverTokenAuth(c *gin.Context, token string) {
	path := c.Request.URL.Path
	allowed := distributionRequest(c)
	if !allowed {
		abortWithOpenAiMessage(c, http.StatusForbidden, common.TranslateMessage(c, i18n.MsgTokenInvalid))
		return
	}
	identity, err := service.AuthenticateRiverKey(token)
	if err != nil {
		abortWithOpenAiMessage(c, http.StatusUnauthorized, common.TranslateMessage(c, i18n.MsgTokenInvalid))
		return
	}
	c.Set(service.RiverIdentityKey, identity)
	if path == "/v1/models" {
		models := make([]gin.H, 0, len(identity.Models))
		for _, m := range identity.Models {
			models = append(models, gin.H{"id": m, "object": "model", "owned_by": "river"})
		}
		c.AbortWithStatusJSON(http.StatusOK, gin.H{"object": "list", "data": models})
		return
	}
	user := model.UserBase{Id: riverPrincipalID(identity.Customer), Username: "river-" + identity.Customer, Role: common.RoleCommonUser, Status: common.UserStatusEnabled, Group: identity.Group}
	user.WriteContext(c)
	common.SetContextKey(c, constant.ContextKeyUsingGroup, identity.Group)
	t := &model.Token{Id: riverPrincipalID(identity.Key), UserId: user.Id, Name: "river-" + identity.Key, Key: identity.Key, Group: identity.Group, UnlimitedQuota: true, ModelLimitsEnabled: true, ModelLimits: strings.Join(identity.Models, ",")}
	if err := SetupContextForToken(c, t); err != nil {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	c.Next()
}

// RiverPlaygroundAuth never falls back to a personal wallet for linked accounts.
func RiverPlaygroundAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		const header = "X-River-Playground-Key"
		uid := c.GetInt("id")
		selection := c.GetHeader(header)
		c.Request.Header.Del(header)
		if selection == "" && model.RiverDirectAccount(uid) {
			c.Next()
			return
		}
		deny := func() {
			abortWithOpenAiMessage(c, http.StatusForbidden, common.TranslateMessage(c, i18n.MsgTokenInvalid))
		}
		tokenID, err := strconv.Atoi(selection)
		session, ok := GetSessionAuthIdentity(c)
		if err != nil || tokenID <= 0 || !ok || session.UserID != uid || c.GetBool("use_access_token") {
			deny()
			return
		}
		token, err := model.GetTokenByIds(tokenID, uid)
		if err != nil || token.Status != common.TokenStatusEnabled || !model.IsRiverCustomerGroup(token.Group) {
			deny()
			return
		}
		// The dashboard session is only needed for key selection.
		c.Request.Header.Del("Authorization")
		c.Request.Header.Del("Cookie")
		// Use the API endpoint for channel filtering, accounting and group selection.
		// The playground group override must never override the reseller group.
		c.Request.URL.Path = "/v1/chat/completions"
		if !distributionRequest(c) {
			deny()
			return
		}
		authorizeRiverToken(c, token, deny, ModelRequestRateLimit())
	}
}

func riverNativeTokenAuth(c *gin.Context, raw string) {
	allowed := distributionRequest(c)
	deny := func() {
		abortWithOpenAiMessage(c, http.StatusUnauthorized, common.TranslateMessage(c, i18n.MsgTokenInvalid))
	}
	if !allowed {
		deny()
		return
	}
	token, err := model.RiverToken(raw)
	if err != nil {
		deny()
		return
	}
	authorizeRiverToken(c, token, deny, (*gin.Context).Next)
}

func authorizeRiverToken(c *gin.Context, token *model.Token, deny func(), next gin.HandlerFunc) {
	path := c.Request.URL.Path
	user, err := model.GetUserCache(token.UserId)
	if err != nil || !model.RiverTokenOwner(token.UserId, user.Group) || user.Status != common.UserStatusEnabled || user.Role != common.RoleCommonUser {
		deny()
		return
	}
	id, err := service.AuthenticateRiverToken(token.UserId, token.Id)
	if err != nil {
		deny()
		return
	}
	if ips := strings.Fields(id.IPs); len(ips) > 0 {
		ip := net.ParseIP(c.ClientIP())
		if ip == nil || !common.IsIpInCIDRList(ip, ips) {
			deny()
			return
		}
	}
	if path == "/v1/models" {
		models := make([]gin.H, 0, len(id.Models))
		for _, m := range id.Models {
			models = append(models, gin.H{"id": m, "object": "model", "owned_by": "river"})
		}
		c.AbortWithStatusJSON(http.StatusOK, gin.H{"object": "list", "data": models})
		return
	}
	c.Set(service.RiverIdentityKey, id)
	user.WriteContext(c)
	common.SetContextKey(c, constant.ContextKeyUserGroup, id.Group)
	common.SetContextKey(c, constant.ContextKeyUsingGroup, id.Group)
	token.Group = id.Group
	token.ModelLimitsEnabled = true
	token.ModelLimits = strings.Join(id.Models, ",")
	if SetupContextForToken(c, token) != nil {
		deny()
		return
	}
	next(c)
}

func riverDashboardAllowed(c *gin.Context, user *model.UserBase) bool {
	if model.IsRiverCustomerGroup(user.Group) {
		return false
	}
	if user.Role >= common.RoleAdminUser {
		return true
	}
	path := c.FullPath()
	protected := path == "/api/user/self" && c.Request.Method == http.MethodDelete || strings.HasPrefix(path, "/api/subscription/") || strings.HasPrefix(path, "/api/token/") || strings.HasPrefix(path, "/api/log/") || strings.HasPrefix(path, "/api/data/")
	for _, prefix := range []string{"topup", "pay", "amount", "stripe/", "creem/", "waffo", "aff", "checkin", "token", "access-tokens"} {
		if strings.HasPrefix(path, "/api/user/"+prefix) {
			protected = true
			break
		}
	}
	if !protected {
		return true
	}
	return model.RiverDirectAccount(user.Id)
}
