package controller

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const riverInviteCookie = "river_invite"

func setRiverInvite(c *gin.Context, value string, maxAge int) {
	for _, path := range []string{"/api/river", "/api/user/register"} {
		http.SetCookie(c.Writer, &http.Cookie{Name: riverInviteCookie, Value: value, Path: path, HttpOnly: true, Secure: !localRiverHost(c.Request.Host), SameSite: http.SameSiteStrictMode, MaxAge: maxAge})
	}
}
func localRiverHost(host string) bool {
	u, err := url.Parse("https://" + host)
	return err == nil && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost")
}

// The fragment is exchanged before login. Never forward it in a redirect URL.
func RiverInvite(c *gin.Context) {
	origin, err := url.Parse(c.GetHeader("Origin"))
	if err != nil || !strings.EqualFold(origin.Host, c.Request.Host) || origin.Scheme != "https" && !(origin.Scheme == "http" && localRiverHost(origin.Host)) || c.GetHeader("X-River-Console") != "1" {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	var input struct{ Code string }
	if common.DecodeJson(http.MaxBytesReader(c.Writer, c.Request.Body, 1024), &input) != nil {
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	if input.Code == "" {
		setRiverInvite(c, "", -1)
		common.ApiSuccess(c, nil)
		return
	}
	if _, err = hex.DecodeString(input.Code); err != nil || len(input.Code) != 64 {
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	if _, err := previewRiverInvite(c, input.Code); err != nil {
		common.ApiErrorT(c, "Invitation expired")
		return
	}
	setRiverInvite(c, input.Code, 1800)
	common.ApiSuccess(c, nil)
}
func riverInviteFingerprint(token string) string {
	if len(token) != 64 {
		return ""
	}
	return fmt.Sprintf("%x", sha256.Sum256([]byte(token)))
}
func RiverPublicBrand(c *gin.Context) {
	if !service.RiverEnabled() {
		common.ApiSuccess(c, nil)
		return
	}
	raw, _, err := service.RiverConsole(c.Request.Context(), service.RiverCommand{Host: c.Request.Host, Action: gin.H{"Op": "publicBrand"}})
	if err != nil {
		common.ApiErrorT(c, "Service unavailable")
		return
	}
	common.ApiSuccess(c, raw)
}

// This header is only a deployment proof, never a user or API credential.
func RiverDomainProof(c *gin.Context) {
	challenge := c.GetHeader("X-River-Challenge")
	secret := os.Getenv("RESELLER_INTERNAL_SECRET")
	if _, err := hex.DecodeString(challenge); err != nil || len(challenge) != 64 || len(secret) < 32 || !service.RiverEnabled() {
		c.Status(http.StatusBadRequest)
		return
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte("river-domain-v1\n" + strings.ToLower(c.Request.Host) + "\n" + challenge))
	c.Header("X-River-Proof", hex.EncodeToString(mac.Sum(nil)))
	c.Status(http.StatusNoContent)
}

func previewRiverInvite(c *gin.Context, code string) (service.RiverReply, error) {
	_, reply, err := service.RiverConsole(c.Request.Context(), service.RiverCommand{Host: c.Request.Host, Invite: code, Action: gin.H{"Op": "previewInvite"}})
	return reply, err
}
