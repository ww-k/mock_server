package server

import (
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type Service struct {
	ID      string `json:"id" gorm:"primaryKey"`
	Name    string `json:"name"`
	Code    string `json:"code" gorm:"type:varchar(128);uniqueIndex"`
	BaseURL string `json:"baseUrl"`
}
type Route struct {
	ID           string `json:"id" gorm:"primaryKey"`
	ServiceID    string `json:"serviceId" gorm:"index"`
	Name         string `json:"name"`
	Method       string `json:"method"`
	Path         string `json:"path"`
	Enabled      bool   `json:"enabled"`
	ActiveCaseID string `json:"activeCaseId,omitempty"`
}
type Case struct {
	ID                  string            `json:"id" gorm:"primaryKey"`
	Name                string            `json:"name"`
	ResponseStatus      int               `json:"responseStatus"`
	ResponseHeaders     map[string]string `json:"responseHeaders" gorm:"-"`
	ResponseHeadersJSON string            `json:"-"`
	ResponseBody        string            `json:"responseBody"`
}
type Scenario struct {
	ID          string `json:"id" gorm:"primaryKey"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

// RouteCase is the many-to-many binding between a route and the cases
// picked for it most often. Binding is a shortcut for choosing a case, so
// routes.active_case_id may point at a case whether or not it is bound.
type RouteCase struct {
	RouteID string `json:"routeId" gorm:"primaryKey;autoIncrement:false"`
	CaseID  string `json:"caseId" gorm:"primaryKey;autoIncrement:false"`
}
type ScenarioBinding struct {
	ScenarioID string `json:"scenarioId" gorm:"primaryKey;autoIncrement:false"`
	RouteID    string `json:"routeId" gorm:"primaryKey;autoIncrement:false"`
	CaseID     string `json:"caseId"`
}

type store struct {
	db     *gorm.DB
	routes routeIndex
}

func newStore(driver, dsn string) (*store, error) {
	var dialector gorm.Dialector
	switch strings.ToLower(driver) {
	case "mysql":
		dsn = withClientFoundRows(dsn)
		if err := ensureMySQLDatabase(dsn); err != nil {
			return nil, err
		}
		dialector = mysql.Open(dsn)
	case "postgres", "postgresql":
		dialector = postgres.Open(dsn)
	default:
		return nil, fmt.Errorf("unsupported database driver %q", driver)
	}
	db, err := gorm.Open(dialector, &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	if err := db.AutoMigrate(&Service{}, &Route{}, &Case{}, &RouteCase{}, &Scenario{}, &ScenarioBinding{}); err != nil {
		return nil, fmt.Errorf("migrate database: %w", err)
	}
	state := &store{db: db}
	if err := state.routes.build(db); err != nil {
		return nil, fmt.Errorf("build route table: %w", err)
	}
	return state, nil
}

// withClientFoundRows asks MySQL to report matched rows instead of changed
// rows. The management API tells a missing row from an unchanged one by
// RowsAffected, and without this flag a save that changes nothing would be
// reported as not found.
func withClientFoundRows(dsn string) string {
	if strings.Contains(dsn, "clientFoundRows=") {
		return dsn
	}
	separator := "?"
	if strings.Contains(dsn, "?") {
		separator = "&"
	}
	return dsn + separator + "clientFoundRows=true"
}

func ensureMySQLDatabase(dsn string) error {
	mainPart, query := dsn, ""
	if index := strings.IndexByte(dsn, '?'); index >= 0 {
		mainPart, query = dsn[:index], dsn[index:]
	}
	slash := strings.LastIndexByte(mainPart, '/')
	if slash <= 0 || slash == len(mainPart)-1 {
		return fmt.Errorf("MySQL DSN must include a database name")
	}
	database := mainPart[slash+1:]
	rootDSN := mainPart[:slash] + "/" + query
	db, err := sql.Open("mysql", rootDSN)
	if err != nil {
		return fmt.Errorf("open MySQL server connection: %w", err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE DATABASE IF NOT EXISTS `" + strings.ReplaceAll(database, "`", "``") + "`"); err != nil {
		return fmt.Errorf("create MySQL database %q: %w", database, err)
	}
	return nil
}
func prepareCase(item *Case) error {
	if item.ResponseHeaders == nil {
		item.ResponseHeaders = map[string]string{}
	}
	encoded, err := json.Marshal(item.ResponseHeaders)
	if err != nil {
		return err
	}
	item.ResponseHeadersJSON = string(encoded)
	return nil
}
func hydrateCase(item *Case) {
	item.ResponseHeaders = map[string]string{}
	if item.ResponseHeadersJSON != "" {
		_ = json.Unmarshal([]byte(item.ResponseHeadersJSON), &item.ResponseHeaders)
	}
}
func hydrateCases(items []Case) {
	for i := range items {
		hydrateCase(&items[i])
	}
}

func newID(prefix string) string {
	var bytes [12]byte
	if _, err := rand.Read(bytes[:]); err == nil {
		return fmt.Sprintf("%s-%x", prefix, bytes)
	}
	return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
}
