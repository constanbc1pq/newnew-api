package model

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"github.com/QuantumNous/new-api/constant"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

const RiverCustomerGroup = "river_customer"

// Keep existing isolated accounts protected during rolling upgrades.
func IsRiverCustomerGroup(group string) bool {
	return group == RiverCustomerGroup || group == "river_factory"
}

// A customer owns the tokens even before its contact claims dashboard access.
// It has no password, linked identity or usable personal wallet.
var ErrRiverLoginTaken = errors.New("Username is already taken")

func CreateRiverCustomer(login, display string) (int, error) {
	if login == "" || display == "" {
		return 0, gorm.ErrInvalidData
	}
	var count int64
	if err := DB.Unscoped().Model(&User{}).Where("LOWER(username) = ?", strings.ToLower(login)).Count(&count).Error; err != nil {
		return 0, err
	}
	if count > 0 {
		return 0, ErrRiverLoginTaken
	}
	// The reseller profile retains the full label even when it exceeds
	// the native display name limit.
	if runes := []rune(display); len(runes) > 20 {
		display = string(runes[:20])
	}
	u := User{Username: login, DisplayName: display, Group: RiverCustomerGroup, Role: common.RoleCommonUser, Status: common.UserStatusEnabled, AffCode: common.GetUUID(), CreatedAt: common.GetTimestamp()}
	err := DB.Create(&u).Error
	if err != nil {
		if taken, checkErr := CheckUserExistOrDeleted(login, ""); checkErr == nil && taken {
			return 0, ErrRiverLoginTaken
		}
	}
	return u.Id, err
}

func riverDigest(secret string) string { return fmt.Sprintf("rh2_%x", sha256.Sum256([]byte(secret))) }

func PrepareRiverToken(uid int) (*Token, string, error) {
	u, err := GetUserById(uid, false)
	if err != nil || !RiverTokenOwner(uid, u.Group) || u.Status != common.UserStatusEnabled || u.Role != common.RoleCommonUser {
		return nil, "", gorm.ErrRecordNotFound
	}
	raw, err := common.GenerateKey()
	if err != nil {
		return nil, "", err
	}
	raw = "r2_" + raw
	token := &Token{UserId: uid, Name: "RIVER", Key: riverDigest(raw), Status: common.TokenStatusDisabled, CreatedTime: common.GetTimestamp(), UnlimitedQuota: true, ExpiredTime: -1, Group: RiverCustomerGroup}
	if err = token.Insert(); err != nil {
		return nil, "", err
	}
	return token, "sk-" + raw, nil
}

func RiverToken(raw string) (*Token, error) {
	if len(raw) != 51 || !strings.HasPrefix(raw, "r2_") {
		return nil, gorm.ErrRecordNotFound
	}
	var t Token
	err := DB.Where(&Token{Key: riverDigest(raw), Status: common.TokenStatusEnabled}).First(&t).Error
	if err != nil || !IsRiverCustomerGroup(t.Group) {
		return nil, gorm.ErrRecordNotFound
	}
	return &t, nil
}

func ActivateRiverTokens(tokens []*Token, previous int) error {
	if len(tokens) == 0 {
		return gorm.ErrInvalidData
	}
	t := tokens[0]
	return DB.Transaction(func(tx *gorm.DB) error {
		if previous > 0 {
			if err := tx.Model(&Token{}).Where("id = ? AND user_id = ?", previous, t.UserId).Update("status", common.TokenStatusDisabled).Error; err != nil {
				return err
			}
		}
		for _, t := range tokens {
			res := tx.Model(&Token{}).Where("id = ? AND user_id = ? AND status = ?", t.Id, t.UserId, common.TokenStatusDisabled).Update("status", common.TokenStatusEnabled)
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected != 1 {
				return gorm.ErrRecordNotFound
			}
		}
		return nil
	})
}

// The local guard is written before the remote claim. It cannot grant access:
// only the reseller service can authorize a customer or assign a wallet.
type RiverCustomerGuard struct {
	UserId    int    `gorm:"primaryKey;autoIncrement:false"`
	Operation string `gorm:"size:80;not null"`
}

func RiverDirectAccount(userID int) bool {
	var count int64
	return DB.Model(&RiverCustomerGuard{}).Where("user_id = ?", userID).Count(&count).Error == nil && count == 0
}

func GuardRiverClaim(userID int, operation string) error {
	if userID < 1 || operation == "" || len(operation) > 80 {
		return gorm.ErrInvalidData
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var target User
		if err := lockForUpdate(tx).First(&target, userID).Error; err != nil {
			return err
		}
		if target.Status != common.UserStatusEnabled || target.Role != common.RoleCommonUser || IsRiverCustomerGroup(target.Group) {
			return gorm.ErrInvalidData
		}
		if target.Quota != 0 || target.AffQuota != 0 {
			return ErrRiverAssets
		}
		var count int64
		if err := tx.Model(&UserSubscription{}).Where("user_id = ? AND status = ? AND end_time > ?", userID, "active", common.GetTimestamp()).Count(&count).Error; err != nil {
			return err
		}
		if count != 0 {
			return ErrRiverAssets
		}
		if err := tx.Model(&Token{}).Where("user_id = ?", userID).Count(&count).Error; err != nil {
			return err
		}
		if count != 0 {
			return ErrRiverAssets
		}
		for _, order := range []any{&TopUp{}, &SubscriptionOrder{}} {
			var count int64
			if err := tx.Model(order).Where("user_id = ? AND status = ?", userID, common.TopUpStatusPending).Count(&count).Error; err != nil {
				return err
			}
			if count > 0 {
				return ErrRiverAssets
			}
		}
		var guard RiverCustomerGuard
		err := tx.Where("user_id = ?", userID).First(&guard).Error
		if err == nil {
			if guard.Operation == operation {
				return nil
			}
			return gorm.ErrInvalidData
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		return tx.Create(&RiverCustomerGuard{UserId: userID, Operation: operation}).Error
	})
}
func ReleaseRiverGuard(userID int, operation string) error {
	q := DB.Where("user_id = ?", userID)
	if operation != "" {
		q = q.Where("operation = ?", operation)
	}
	return q.Delete(&RiverCustomerGuard{}).Error
}

// Include only relay paths with synchronous usage settlement and rollback.
var DistributionEndpoints = map[string]constant.EndpointType{
	"/v1/chat/completions":   constant.EndpointTypeOpenAI,
	"/v1/responses":          constant.EndpointTypeOpenAIResponse,
	"/v1/responses/compact":  constant.EndpointTypeOpenAIResponseCompact,
	"/v1/images/generations": constant.EndpointTypeImageGeneration,
	"/v1/images/edits":       constant.EndpointTypeImageGeneration,
	"/v1/messages":           constant.EndpointTypeAnthropic,
}

func (ch *Channel) SupportsDistributionPath(name, path string) bool {
	endpoint, ok := DistributionEndpoints[path]
	if !ok || name == "" || ch.Type == constant.ChannelTypeTaskPlugin {
		return false
	}
	if constant.IsAdvancedCustomChannel(ch.Type) {
		cfg := ch.GetOtherSettings().AdvancedCustom
		return cfg != nil && cfg.SupportsPathForModel(path, name)
	}
	if ch.Type == constant.ChannelTypeOpenAI && (endpoint == constant.EndpointTypeOpenAIResponse || endpoint == constant.EndpointTypeOpenAIResponseCompact) && !common.IsImageGenerationModel(name) {
		return true
	}
	return slices.Contains(common.GetEndpointTypesByChannelType(ch.Type, name), endpoint)
}

var ErrRiverAssets = errors.New("Resolve personal assets before linking")

// Tokens remain distribution-only even after the customer has a login.
func RiverTokenOwner(uid int, group string) bool {
	if IsRiverCustomerGroup(group) {
		return true
	}
	var count int64
	return uid > 0 && DB.Model(&RiverCustomerGuard{}).Where("user_id = ?", uid).Count(&count).Error == nil && count == 1
}

func ActivateRiverAccount(uid int, username, email, password string, consume func() error) error {
	hash, err := common.HashAccountPassword(password)
	if err != nil {
		return err
	}
	var version int64
	err = DB.Transaction(func(tx *gorm.DB) error {
		var u User
		if err := lockForUpdate(tx).First(&u, uid).Error; err != nil {
			return err
		}
		if u.Username != username || u.Id != uid || uid <= 0 || !IsRiverCustomerGroup(u.Group) || u.Password != "" || u.Email != "" || u.Status != common.UserStatusEnabled || u.Role != common.RoleCommonUser {
			return gorm.ErrInvalidData
		}
		if err := lockNormalizedEmail(tx, email); err != nil {
			return err
		}
		if err := ensureEmailAvailableWithTx(tx, email, uid); err != nil {
			return err
		}
		if err := tx.Create(&RiverCustomerGuard{UserId: uid, Operation: common.GetUUID()}).Error; err != nil {
			return err
		}
		result := tx.Model(&u).Where("password = '' AND email = ''").Updates(map[string]any{"email": email, "password": hash, "group": "default"})
		if result.Error != nil || result.RowsAffected != 1 {
			return gorm.ErrInvalidData
		}
		version, err = IncrementUserAuthVersionWithTx(tx, uid)
		if err != nil {
			return err
		}
		return consume()
	})
	if err != nil {
		return err
	}
	if err = publishCommittedUserAuthVersion(uid, version); err != nil {
		return err
	}
	return PublishUserAuthCache(uid)
}
