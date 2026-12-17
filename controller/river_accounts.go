package controller

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
)

var riverUsername = regexp.MustCompile("^[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,19}$")

func riverThrottle(c *gin.Context, key string, limit, seconds int) bool {
	if !common.RedisEnabled || common.RDB == nil {
		return false
	}
	n, err := common.RDB.Eval(c.Request.Context(), `local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n`, []string{"river:accounts:" + key}, seconds).Int()
	return err == nil && n <= limit
}

func riverActivationCode(c *gin.Context, invite, email, code string, send bool) error {
	ctx := c.Request.Context()
	key := fmt.Sprintf("river:otp:%x", sha256.Sum256([]byte(invite+"\n"+email)))
	if send {
		if !riverThrottle(c, "send:"+riverInviteFingerprint(invite), 1, 60) || !riverThrottle(c, fmt.Sprintf("mail:%x", sha256.Sum256([]byte(email))), 5, 3600) {
			return errors.New("Too many requests")
		}
		n, err := rand.Int(rand.Reader, big.NewInt(100000000))
		if err != nil {
			return err
		}
		code = fmt.Sprintf("%08d", n)
	}
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(invite+"\n"+email+"\n"+code)))
	if !send {
		if len(code) != 8 || !riverThrottle(c, "attempt:"+key, 5, 600) {
			return errors.New("Invalid verification code")
		}
		n, err := common.RDB.Eval(ctx, `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0`, []string{key}, hash).Int()
		if err != nil || n != 1 {
			return errors.New("Invalid verification code")
		}
		return nil
	}
	if err := common.RDB.Set(ctx, key, hash, 10*time.Minute).Err(); err != nil {
		return err
	}
	subject := i18n.T(c, i18n.MsgEmailVerificationSubject, map[string]any{"SystemName": common.SystemName})
	content := fmt.Sprintf("<p>%s</p><p>%s</p>", i18n.T(c, i18n.MsgEmailVerificationCode, map[string]any{"Code": code}), i18n.T(c, i18n.MsgEmailVerificationValidity, map[string]any{"Minutes": 10}))
	return common.SendEmail(subject, email, content)
}

// The invitation travels only in a fragment and a same-origin POST body.
// Ordinary registration, password reset and activation codes are independent.
func RiverActivate(c *gin.Context) {
	origin, err := url.Parse(c.GetHeader("Origin"))
	if err != nil || !strings.EqualFold(origin.Host, c.Request.Host) || origin.Scheme != "https" && !(origin.Scheme == "http" && localRiverHost(origin.Host)) || c.GetHeader("X-River-Console") != "1" || c.ContentType() != "application/json" {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	var input struct {
		Invite, Email, Username, Password, Code, Step string
		Consent                                       bool
	}
	if common.DecodeJson(http.MaxBytesReader(c.Writer, c.Request.Body, 4096), &input) != nil || len(input.Invite) != 64 || !common.RegisterEnabled || !common.PasswordLoginEnabled || !common.PasswordRegisterEnabled {
		common.ApiErrorT(c, "Invitation expired")
		return
	}
	if _, err = hex.DecodeString(input.Invite); err != nil {
		common.ApiErrorT(c, "Invitation expired")
		return
	}
	email, err := service.ValidateAccountEmail(input.Email)
	if err != nil {
		common.ApiErrorT(c, "Invalid email address")
		return
	}
	cmd := service.RiverCommand{Host: c.Request.Host, Fingerprint: fmt.Sprintf("%x", sha256.Sum256([]byte(input.Invite+"\n"+email))), Invite: input.Invite, Action: gin.H{"Op": "activationInfo"}}
	_, info, err := service.RiverConsole(c.Request.Context(), cmd)
	if err != nil || info.CustomerUserID <= 0 {
		common.ApiErrorT(c, "Invitation expired")
		return
	}
	// Never start a second verification or overwrite a completed activation,
	// even when the reseller service has a receipt for a previous attempt.
	managed, err := model.GetUserById(info.CustomerUserID, true)
	if err != nil || !model.IsRiverCustomerGroup(managed.Group) || managed.Status != common.UserStatusEnabled || managed.Role != common.RoleCommonUser || managed.Password != "" || managed.Email != "" {
		common.ApiErrorT(c, "Invitation expired")
		return
	}
	if input.Step == "send" {
		if riverActivationCode(c, input.Invite, email, "", true) != nil {
			common.ApiErrorT(c, "Unable to send a code. Try again later.")
			return
		}
		common.ApiSuccess(c, gin.H{"agency": info.InviteAgency, "customer": info.InviteCustomer, "username": managed.Username})
		return
	}
	legal := system_setting.GetLegalSettings()
	if (!input.Consent && (legal.UserAgreement != "" || legal.PrivacyPolicy != "")) || input.Step != "activate" || (input.Username != "" && input.Username != managed.Username) || common.ValidateNewAccountPassword(input.Password) != nil {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	release := lockRiverUser(c, info.CustomerUserID, false)
	if release == nil {
		return
	}
	defer release()
	if riverActivationCode(c, input.Invite, email, input.Code, false) != nil {
		common.ApiErrorT(c, "Verification code is incorrect or has expired")
		return
	}
	cmd.Action = gin.H{"Op": "activateCustomer"}
	cmd.CustomerUserID = info.CustomerUserID
	err = model.ActivateRiverAccount(info.CustomerUserID, managed.Username, email, input.Password, func() error {
		_, _, err := service.RiverConsole(c.Request.Context(), cmd)
		return err
	})
	if err != nil {
		common.ApiErrorT(c, "Could not activate this account. Check the username, email and invitation.")
		return
	}
	common.ApiSuccess(c, nil)
}

func riverLinkTarget(c *gin.Context, cmd service.RiverCommand, key string) (*model.User, error) {
	unavailable := errors.New("Account unavailable for linking")
	if !riverThrottle(c, fmt.Sprintf("lookup:%d", cmd.UserID), 15, 600) {
		return nil, unavailable
	}
	var u *model.User
	var err error
	key = strings.TrimSpace(key)
	if uid, e := strconv.Atoi(key); e == nil && uid > 0 {
		u, err = model.GetUserById(uid, false)
	} else if common.Validate.Var(key, "required,email,max=50") == nil {
		u, err = model.GetUniqueUserByEmail(model.NormalizeEmail(key))
	}
	if err != nil || u == nil || u.Id == cmd.UserID || u.Role != common.RoleCommonUser || u.Status != common.UserStatusEnabled || model.IsRiverCustomerGroup(u.Group) || !model.RiverDirectAccount(u.Id) {
		return nil, unavailable
	}
	cmd.Action = gin.H{"Op": "linkLookup"}
	cmd.CustomerUserID = u.Id
	if _, r, err := service.RiverConsole(c.Request.Context(), cmd); err != nil || !r.Ready {
		return nil, unavailable
	}
	return u, nil
}
