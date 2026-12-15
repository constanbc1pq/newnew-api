package middleware

import (
	"crypto/sha256"
	"encoding/binary"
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
