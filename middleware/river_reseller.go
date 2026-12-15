package middleware

import (
	"crypto/sha256"
	"encoding/binary"
	"net"
	"net/http"
	"slices"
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
func riverTokenAuth(c *gin.Context, token string) {
	path := c.Request.URL.Path
	allowed := false
	switch c.Request.Method {
	case http.MethodGet:
		allowed = path == "/v1/responses" || path == "/v1/models"
	case http.MethodPost:
		allowed = slices.Contains([]string{"/v1/responses", "/v1/responses/compact", "/v1/images/generations", "/v1/images/edits", "/v1/chat/completions"}, path)
	}
	if c.Query("key") != "" {
		allowed = false
	}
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

func riverNativeTokenAuth(c *gin.Context, raw string) {
	path := c.Request.URL.Path
	allowed := c.Request.Method == http.MethodGet && (path == "/v1/responses" || path == "/v1/models") || c.Request.Method == http.MethodPost && slices.Contains([]string{"/v1/responses", "/v1/responses/compact", "/v1/images/generations", "/v1/images/edits", "/v1/chat/completions"}, path)
	deny := func() {
		abortWithOpenAiMessage(c, http.StatusUnauthorized, common.TranslateMessage(c, i18n.MsgTokenInvalid))
	}
	if !allowed || c.Query("key") != "" {
		deny()
		return
	}
	token, err := model.RiverToken(raw)
	if err != nil {
		deny()
		return
	}
	user, err := model.GetUserCache(token.UserId)
	if err != nil || user.Group != model.RiverFactoryGroup || user.Status != common.UserStatusEnabled || user.Role != common.RoleCommonUser {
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
	c.Next()
}

func riverDashboardAllowed(c *gin.Context, user *model.UserBase) bool {
	if user.Group == model.RiverFactoryGroup {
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
