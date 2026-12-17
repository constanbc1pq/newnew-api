package model

import (
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

// Only funds explicitly attested by the platform can move out of a personal wallet.
type RiverAllowance struct {
	Owner                    int `gorm:"primaryKey;autoIncrement:false"`
	Agency                   int64
	Remaining, Baseline      int64
	GrantID                  string `gorm:"size:80"`
	Auto                     bool   `gorm:"index"`
	Threshold, Amount, Daily int64
}
type RiverTransfer struct {
	Operation                                 string `gorm:"primaryKey;size:80"`
	Owner, Actor                              int
	Agency, Amount, Threshold, Daily, Created int64
	Units, Prior                              int64
	Kind, Status                              string `gorm:"size:32;index"`
	Source                                    string `gorm:"size:190;uniqueIndex"`
	Reason                                    string `gorm:"size:500"`
	GrantID                                   string `gorm:"size:80"`
	Automatic                                 bool
}
type RiverWalletSummary struct {
	Personal, Transferable, Threshold, Amount, Daily int64
	Auto                                             bool
	Recent                                           []RiverTransfer
}

var walletID = regexp.MustCompile(`^[a-zA-Z0-9_-]{8,80}$`)
var walletInvalid = errors.New("Invalid wallet operation")

func (a *RiverAllowance) available(u *User) int64 {
	return max(0, min(int64(u.Quota), a.Remaining-max(0, int64(u.UsedQuota)-a.Baseline)))
}
func walletMoney(q int64) int64 {
	if common.QuotaPerUnit <= 0 {
		return 0
	}
	return decimal.NewFromInt(max(q, 0)).Mul(decimal.NewFromInt(100)).DivRound(decimal.NewFromFloat(common.QuotaPerUnit), 10).Floor().IntPart() * 10000
}
func transferUnits(n int64) (int64, error) {
	if n <= 0 || n > 1_000_000_000_000_000 || n%10000 != 0 || common.QuotaPerUnit <= 0 {
		return 0, walletInvalid
	}
	d := decimal.NewFromInt(n).Mul(decimal.NewFromFloat(common.QuotaPerUnit)).Shift(-6)
	q, err := common.WalletQuotaFromDecimalStrict(d)
	if err != nil || q <= 0 || !d.Equal(decimal.NewFromInt(int64(q))) {
		return 0, walletInvalid
	}
	return int64(q), nil
}
func RiverWallet(owner int, agency int64) (RiverWalletSummary, error) {
	var s RiverWalletSummary
	var a RiverAllowance
	var u User
	if err := DB.Select("id", "quota", "used_quota").First(&u, owner).Error; err != nil {
		return s, err
	}
	if err := DB.Where("owner=? AND agency=?", owner, agency).Find(&a).Error; err != nil {
		return s, err
	}
	s.Personal = walletMoney(int64(u.Quota))
	if !common.BatchUpdateEnabled {
		s.Transferable = walletMoney(a.available(&u))
	}
	s.Auto, s.Amount, s.Threshold, s.Daily = a.Auto, a.Amount, a.Threshold, a.Daily
	err := DB.Where("owner=? AND agency=?", owner, agency).Order("created DESC").Limit(20).Find(&s.Recent).Error
	return s, err
}

func ApplyRiverWallet(x RiverTransfer) (RiverTransfer, error) {
	if !walletID.MatchString(x.Operation) || x.Owner <= 0 || x.Agency <= 0 || x.Actor <= 0 || len(x.Reason) > 500 || len(x.Source) > 180 || common.BatchUpdateEnabled && x.Kind != "walletAuto" {
		return x, walletInvalid
	}
	if x.Kind == "walletAuthorize" {
		if strings.TrimSpace(x.Source) == "" || strings.TrimSpace(x.Reason) == "" || x.Actor == x.Owner {
			return x, walletInvalid
		}
		x.Source = "verified:" + strings.ToLower(strings.Join(strings.Fields(x.Source), ""))
	} else {
		if x.Actor != x.Owner {
			return x, walletInvalid
		}
		x.Source = "op:" + x.Operation
	}
	err := DB.Transaction(func(tx *gorm.DB) error {
		var u User
		if err := lockForUpdate(tx).First(&u, x.Owner).Error; err != nil {
			return err
		}
		if u.Status != common.UserStatusEnabled || u.Role != common.RoleCommonUser || IsRiverCustomerGroup(u.Group) {
			return walletInvalid
		}
		var prev RiverTransfer
		if err := tx.Where("operation=?", x.Operation).Find(&prev).Error; err != nil {
			return err
		}
		if prev.Operation != "" {
			if prev.Owner != x.Owner || prev.Agency != x.Agency || prev.Actor != x.Actor || prev.Amount != x.Amount || prev.Kind != x.Kind || prev.Source != x.Source || prev.Automatic != x.Automatic || prev.Threshold != x.Threshold || prev.Daily != x.Daily || prev.Reason != x.Reason {
				return walletInvalid
			}
			x = prev
			return nil
		}
		var a RiverAllowance
		if err := lockForUpdate(tx).Where("owner=?", x.Owner).Find(&a).Error; err != nil {
			return err
		}
		if a.Agency != x.Agency {
			a = RiverAllowance{Owner: x.Owner, Agency: x.Agency}
		}
		a.Remaining = a.available(&u)
		a.Baseline = int64(u.UsedQuota)
		x.Created = time.Now().Unix()
		x.Prior = int64(u.Quota)
		x.Status = "recorded"
		switch x.Kind {
		case "walletAuthorize":
			if x.Amount != 0 {
				q, err := transferUnits(x.Amount)
				if err != nil || q > x.Prior {
					return walletInvalid
				}
				x.Units = q
			}
			a.Remaining = x.Units
			a.GrantID = x.Operation
			a.Auto = false
		case "walletAuto":
			if x.Automatic {
				q, err := transferUnits(x.Amount)
				if err != nil || q > a.Remaining || x.Threshold <= 0 || x.Threshold > 1e15 || x.Daily < x.Amount || x.Daily > 1e15 || common.BatchUpdateEnabled {
					return walletInvalid
				}
			}
			a.Auto, a.Amount, a.Threshold, a.Daily = x.Automatic, x.Amount, x.Threshold, x.Daily
		case "walletTransfer":
			q, err := transferUnits(x.Amount)
			if err != nil || q > a.Remaining {
				return walletInvalid
			}
			if x.Automatic {
				if !a.Auto || a.Amount != x.Amount || a.Threshold != x.Threshold || a.Daily != x.Daily {
					return walletInvalid
				}
				var pending int64
				if err = tx.Model(&RiverTransfer{}).Where("owner=? AND status=?", x.Owner, "pending").Count(&pending).Error; err != nil || pending != 0 {
					return walletInvalid
				}
			}
			res := tx.Model(&User{}).Where("id=? AND quota>=?", x.Owner, q).UpdateColumn("quota", gorm.Expr("quota - ?", q))
			if res.Error != nil || res.RowsAffected != 1 {
				return walletInvalid
			}
			a.Remaining -= q
			x.Units = q
			x.Status = "pending"
		default:
			return walletInvalid
		}
		x.GrantID = a.GrantID
		if err := tx.Save(&a).Error; err != nil {
			return err
		}
		return tx.Create(&x).Error
	})
	if err == nil && x.Kind == "walletTransfer" {
		clearRiverWallet(x.Owner)
	}
	return x, err
}

func clearRiverWallet(owner int) {
	if err := invalidateUserCache(owner); err != nil {
		common.SysError(common.LogText("Personal wallet cache invalidation failed"))
	}
}
func FinishRiverTransfer(x RiverTransfer, status string) error {
	if status != "paid" && status != "returned" {
		return walletInvalid
	}
	err := DB.Transaction(func(tx *gorm.DB) error {
		var u User
		if err := lockForUpdate(tx).Unscoped().First(&u, x.Owner).Error; err != nil {
			return err
		}
		var stored RiverTransfer
		if err := lockForUpdate(tx).Where("operation=? AND owner=?", x.Operation, x.Owner).First(&stored).Error; err != nil {
			return err
		}
		if stored.Status == status {
			return nil
		}
		if stored.Status != "pending" {
			return walletInvalid
		}
		if status == "returned" {
			if err := tx.Unscoped().Model(&User{}).Where("id=?", x.Owner).UpdateColumn("quota", gorm.Expr("quota + ?", stored.Units)).Error; err != nil {
				return err
			}
			if err := tx.Model(&RiverAllowance{}).Where("owner=? AND grant_id=?", stored.Owner, stored.GrantID).UpdateColumn("remaining", gorm.Expr("remaining + ?", stored.Units)).Error; err != nil {
				return err
			}
		}
		return tx.Model(&stored).Update("status", status).Error
	})
	if err == nil && status == "returned" {
		clearRiverWallet(x.Owner)
	}
	return err
}
