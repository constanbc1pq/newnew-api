package controller

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
)

type riverPayload struct {
	Agency, Before int64
	Action         json.RawMessage
}
type riverAction struct {
	Currency                   string
	Exchange                   int64
	Note                       string
	Threshold, Daily           int64
	Enabled                    bool
	Group, Search, Name, Login string
	Models                     []string
	Offset                     int
	Names                      []string
	Reference                  string
	Op, ID, Customer, Method   string
	Target                     int64
	UserID                     int
	Amount                     int64
}

func RiverConsole(c *gin.Context) {
	session, ok := middleware.GetSessionAuthIdentity(c)
	if !ok || c.GetBool("use_access_token") || c.GetHeader("X-River-Console") != "1" || c.ContentType() != "application/json" {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	if origin := c.GetHeader("Origin"); origin != "" {
		u, err := url.Parse(origin)
		if err != nil || !strings.EqualFold(u.Host, c.Request.Host) || u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost")) {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}
	}
	if site := c.GetHeader("Sec-Fetch-Site"); site != "" && site != "same-origin" {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	var request riverPayload
	var x riverAction
	raw, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, 512<<10))
	if err != nil || common.Unmarshal(raw, &request) != nil || common.Unmarshal(request.Action, &x) != nil || x.Op == "" || x.Op == "prepare" || x.Op == "userDirectory" || x.Op == "accountLinked" || x.Op == "eligibleUsers" || x.Op == "platformPayment" || request.Agency < 0 || request.Before < 0 {
		common.ApiErrorT(c, "Invalid input")
		return
	}
	if !service.RiverEnabled() && x.Op == "identity" {
		common.ApiSuccess(c, gin.H{"actor": gin.H{"Role": "direct"}})
		return
	}
	cmd := service.RiverCommand{IncludeRoute: x.Op == "view" && request.Before == 0, UserID: session.UserID, Admin: c.GetInt("role") >= common.RoleAdminUser, Agency: request.Agency, Before: request.Before, Host: c.Request.Host, Action: request.Action}
	switch x.Op {
	case "customerAccount":
		if x.Customer == "" {
			common.ApiErrorT(c, "Invalid input")
			return
		}
		raw, info, err := service.RiverConsole(c.Request.Context(), cmd)
		if err != nil || info.CustomerUserID <= 0 {
			common.ApiErrorT(c, "Access denied")
			return
		}
		var details map[string]any
		user, err := model.GetUserById(info.CustomerUserID, false)
		if err != nil || common.Unmarshal(raw, &details) != nil || details == nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		delete(details, "factory")
		details["username"] = user.Username
		details["displayName"] = user.DisplayName
		common.ApiSuccess(c, details)
		return
	case "linkLookup", "linkCustomer":
		key := x.Search
		if x.Op == "linkCustomer" {
			key = strconv.Itoa(x.UserID)
		}
		target, err := riverLinkTarget(c, cmd, key)
		if err != nil {
			common.ApiErrorT(c, "Account unavailable for linking")
			return
		}
		if x.Op == "linkLookup" {
			name := []rune(target.Username)
			label := "***"
			if len(name) > 2 {
				label = string(name[0]) + "***" + string(name[len(name)-1])
			}
			common.ApiSuccess(c, gin.H{"id": target.Id, "label": label})
			return
		}
		if x.UserID != target.Id {
			common.ApiErrorT(c, "Account unavailable for linking")
			return
		}
		cmd.CustomerUserID = target.Id
	case "receipt":
		if x.Currency != "USD" && x.Currency != "CNY" {
			common.ApiErrorT(c, "Invalid input")
			return
		}
		if x.Currency == "CNY" && (x.Exchange <= 0 || float64(x.Exchange) != math.Round(operation_setting.USDExchangeRate*1e6)) {
			common.ApiErrorT(c, "Exchange rate changed. Refresh and try again.")
			return
		}
	case "retailPreview":
		riverRetailPreview(c, cmd, x.Models)
		return
	case "catalog", "candidates", "saveTemplate", "archiveTemplate", "agency", "policy":
		if !cmd.Admin {
			common.ApiErrorT(c, "Access denied")
			return
		}
		if x.Op == "candidates" {
			riverCandidates(c, cmd, x)
			return
		}
		if x.Op == "catalog" {
			riverCatalog(c)
			return
		}
		if x.Op != "archiveTemplate" {
			routes, err := riverRoutes()
			if err != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			if !validRiverSelection(routes, x) {
				common.ApiErrorT(c, "Select available models in the channel group")
				return
			}
		}
	}
	invitation, _ := c.Cookie(riverInviteCookie)
	if x.Op == "accept" {
		if x.Reference == "" || x.Reference != riverInviteFingerprint(invitation) {
			common.ApiErrorT(c, "Invitation expired")
			return
		}
		cmd.Invite = invitation
	}
	if x.Op == "merchant" || x.Op == "checkout" || x.Op == "procureOnline" {
		if !requirePaymentCompliance(c) {
			return
		}
	}
	if x.Op != "identity" && x.Op != "view" {
		cmd.Fingerprint = fmt.Sprintf("%x", sha256.Sum256(raw))
		context, err := common.Marshal(gin.H{"digest": cmd.Fingerprint})
		if err != nil || middleware.RequireSecurityProof(c, service.VerificationOperation{Scope: service.VerificationScopeRiverWrite, Context: context}) == nil {
			return
		}
	}
	if x.Op == "walletTransfer" || x.Op == "walletAuto" || x.Op == "walletAuthorize" {
		riverWalletAction(c, cmd, x)
		return
	}
	if x.Op == "accept" || x.Op == "agency" || x.Op == "migrate" || x.Op == "approveBinding" {
		uid := x.UserID
		if x.Op == "accept" {
			uid = session.UserID
		} else if !cmd.Admin {
			common.ApiErrorT(c, "Access denied")
			return
		}
		release := lockRiverUser(c, uid, false)
		if release == nil {
			return
		}
		defer release()
		if x.Op == "accept" {
			target, err := model.GetUserById(uid, false)
			if err != nil || target.Role != common.RoleCommonUser || target.Status != common.UserStatusEnabled || model.IsRiverCustomerGroup(target.Group) || !model.RiverDirectAccount(uid) {
				common.ApiErrorT(c, "Access denied")
				return
			}
		}
	}
	if x.Op == "agency" || x.Op == "migrate" || x.Op == "approveBinding" {
		if !cmd.Admin || x.UserID <= 0 {
			common.ApiErrorT(c, "Access denied")
			return
		}
		target, err := model.GetUserById(x.UserID, false)
		if err != nil || target.Status != common.UserStatusEnabled || target.Role != common.RoleCommonUser || model.IsRiverCustomerGroup(target.Group) {
			common.ApiErrorT(c, "Access denied")
			return
		}
		if x.Op == "agency" && !model.RiverDirectAccount(x.UserID) {
			common.ApiErrorT(c, "This account is unavailable")
			return
		}
		if x.Op == "approveBinding" {
			count, err := model.CountUserTokens(target.Id)
			active, subErr := model.HasActiveUserSubscription(target.Id)
			if err != nil || subErr != nil || active || count != 0 || target.Quota != 0 || target.AffQuota != 0 {
				common.ApiErrorT(c, "Resolve personal assets before linking")
				return
			}
		}
	}
	var tokens []*model.Token
	var keys []string
	switch x.Op {
	case "issue", "rotate", "customer", "attachCustomer", "approveBinding":
		prepare := cmd
		prepare.Action = gin.H{"Op": "prepare", "ID": x.ID, "Method": x.Op, "Customer": x.Customer, "UserID": x.UserID}
		_, ready, err := service.RiverConsole(c.Request.Context(), prepare)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		cmd.CustomerUserID = ready.CustomerUserID
		if x.Op == "issue" || x.Op == "rotate" {
			count := 1
			if x.Op == "issue" && len(x.Names) > 0 {
				count = len(x.Names)
			}
			if count > 20 {
				common.ApiErrorT(c, "Invalid input")
				return
			}
			for range count {
				token, key, err := model.PrepareRiverToken(ready.CustomerUserID)
				if err != nil {
					common.ApiErrorT(c, "Unable to prepare customer credentials")
					return
				}
				cmd.TokenID = token.Id
				cmd.Mask = key[len(key)-6:]
				tokens = append(tokens, token)
				keys = append(keys, key)
				cmd.TokenIDs = append(cmd.TokenIDs, token.Id)
				cmd.Masks = append(cmd.Masks, cmd.Mask)
			}
		} else if ready.Ready {
			login, name := strings.TrimSpace(x.Login), strings.TrimSpace(x.Name)
			if x.Op == "attachCustomer" {
				login = "client_" + common.GetUUID()[:12]
				name = login
			}
			if login == "" {
				login = name
			}
			if !riverUsername.MatchString(login) || name == "" || len(name) > 150 {
				common.ApiErrorT(c, "Invalid customer login")
				return
			}
			cmd.CustomerUserID, err = model.CreateRiverCustomer(login, name)
			if errors.Is(err, model.ErrRiverLoginTaken) {
				common.ApiErrorT(c, "Username is already taken")
				return
			}
			if err != nil {
				common.ApiErrorT(c, "Unable to prepare customer credentials")
				return
			}
		}
	case "procureOnline":
		if !riverLiveStripe() || x.Amount < 500000 || x.Amount%10000 != 0 {
			common.ApiErrorT(c, "Invalid input")
			return
		}
	}
	if x.Op == "confirmLink" {
		if cmd.Admin || x.Customer == "" {
			common.ApiErrorT(c, "Access denied")
			return
		}
		release := lockRiverUser(c, session.UserID, false)
		if release == nil {
			return
		}
		defer release()
		if err := model.GuardRiverClaim(session.UserID, x.ID); err != nil {
			if !errors.Is(err, model.ErrRiverAssets) {
				common.ApiErrorT(c, "Account unavailable for linking")
				return
			}
			cmd.Review = true
		}
	}
	if x.Op == "approveBinding" && model.GuardRiverClaim(x.UserID, x.ID) != nil {
		common.ApiErrorT(c, "Resolve personal assets before linking")
		return
	}
	result, reply, err := service.RiverConsole(c.Request.Context(), cmd)
	if err != nil {
		if x.Op == "confirmLink" && !cmd.Review && reply.Error != "" {
			if releaseErr := model.ReleaseRiverGuard(session.UserID, x.ID); releaseErr != nil {
				common.ApiErrorT(c, "Unable to release account restrictions")
				return
			}
		}
		if x.Op == "approveBinding" && reply.Error != "" {
			if releaseErr := model.ReleaseRiverGuard(x.UserID, x.ID); releaseErr != nil {
				common.ApiErrorT(c, "Unable to release account restrictions")
				return
			}
		}
		if x.Op == "identity" && model.RiverDirectAccount(session.UserID) {
			common.ApiSuccess(c, gin.H{"actor": gin.H{"Role": "direct", "UserID": session.UserID}})
			return
		}
		common.ApiError(c, err)
		return
	}
	if x.Op == "transfer" && x.Target == 0 && cmd.Admin && !reply.Replayed {
		if model.ReleaseRiverGuard(x.UserID, "") != nil {
			common.ApiErrorT(c, "Unable to release account restrictions")
			return
		}
	}
	if len(tokens) > 0 {
		if !reply.Bound || reply.Replayed || model.ActivateRiverTokens(tokens, reply.Previous) != nil {
			common.ApiErrorT(c, "Delivery unavailable. Rotate the key.")
			return
		}
		common.ApiSuccess(c, gin.H{"key": keys[0], "keys": keys})
		return
	}
	if x.Op == "procureOnline" {
		riverPurchaseLink(c, reply.Actor.Agency, x)
		return
	}
	if x.Op == "accept" {
		setRiverInvite(c, "", -1)
	}
	if x.Op == "identity" && reply.Actor.Role == "direct" && invitation != "" {
		preview, err := previewRiverInvite(c, invitation)
		if err != nil {
			if preview.Error == "Access denied" {
				setRiverInvite(c, "", -1)
				common.ApiSuccess(c, result)
				return
			}
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		common.ApiSuccess(c, gin.H{"actor": gin.H{"Role": "direct", "UserID": session.UserID, "Invitation": riverInviteFingerprint(invitation), "InviteAgency": preview.InviteAgency, "InviteCustomer": preview.InviteCustomer, "InviteRole": preview.InviteRole}})
		return
	}
	if cmd.IncludeRoute && x.Op == "view" {
		var payload map[string]json.RawMessage
		if common.Unmarshal(result, &payload) != nil {
			common.ApiErrorT(c, "Service unavailable")
			return
		}
		if groupData, ok := payload["internalGroup"]; ok {
			delete(payload, "internalGroup")
			var group string
			var agency struct {
				Models []string
				ID     int64
			}
			if common.Unmarshal(groupData, &group) != nil || common.Unmarshal(payload["agency"], &agency) != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			if reply.WalletOwner > 0 && (cmd.Admin || reply.WalletOwner == cmd.UserID) {
				wallet, err := model.RiverWallet(reply.WalletOwner, agency.ID)
				if err != nil {
					common.ApiErrorT(c, "Service unavailable")
					return
				}
				payload["personal"], err = common.Marshal(wallet)
				if err != nil {
					common.ApiErrorT(c, "Service unavailable")
					return
				}
			}
			payload["receiptExchange"], err = common.Marshal(math.Round(operation_setting.USDExchangeRate * 1e6))
			if err != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			payload["onlineEnabled"], err = common.Marshal(riverLiveStripe())
			if err != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			endpoints, err := distributionCapabilities(group, agency.Models)
			if err != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			payload["endpoints"], err = common.Marshal(endpoints)
			if err != nil {
				common.ApiErrorT(c, "Service unavailable")
				return
			}
			common.ApiSuccess(c, payload)
			return
		}
	}
	common.ApiSuccess(c, result)
}

func RiverStripe(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("agency"), 10, 64)
	mode := c.Param("mode")
	signature := c.GetHeader("Stripe-Signature")
	if err != nil || id <= 0 || mode != "test" && mode != "live" || signature == "" {
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20))
	if err != nil {
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	_, status, err := service.RiverRequest(c.Request.Context(), fmt.Sprintf("/internal/stripe/%d/%s", id, mode), data, signature, c.Request.Host)
	if err != nil {
		c.AbortWithStatus(http.StatusServiceUnavailable)
		return
	}
	c.Status(status)
}
