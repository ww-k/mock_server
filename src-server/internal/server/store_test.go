package server

import (
	"database/sql/driver"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/gin-gonic/gin"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func newMockDB(t *testing.T) (*gorm.DB, sqlmock.Sqlmock) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock: %v", err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() })
	db, err := gorm.Open(mysql.New(mysql.Config{Conn: sqlDB, SkipInitializeWithVersion: true}), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("gorm: %v", err)
	}
	return db, mock
}

// Column order follows the struct field order of each model.
func serviceRows(values ...driver.Value) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "name", "code", "base_url"}).AddRow(values...)
}

func routeRows(values ...driver.Value) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "service_id", "name", "method", "path", "enabled", "active_case_id"}).AddRow(values...)
}

func caseRows(values ...driver.Value) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "name", "response_status", "response_headers_json", "response_body"}).AddRow(values...)
}

func routeCaseRows(values ...driver.Value) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"route_id", "case_id"}).AddRow(values...)
}

func countRows(n int) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"count"}).AddRow(n)
}

func idRows(ids ...string) *sqlmock.Rows {
	rows := sqlmock.NewRows([]string{"id"})
	for _, id := range ids {
		rows.AddRow(id)
	}
	return rows
}

func newTestState(db *gorm.DB) *store {
	state := &store{db: db}
	state.routes.current.Store(&routeTable{
		mocks: map[routeKey][]*routeRecord{
			{"GET", "user", "/api/list"}: {{routeID: "r1", serviceID: "s1", mock: &mockEntry{status: 200, headers: map[string]string{}, body: "old"}}},
		},
		services: map[string]*serviceEntry{"user": {id: "s1"}},
	})
	return state
}

// runHandler executes a management handler against sqlmock and returns the
// recorder, so tests can assert both the SQL and the resulting table state.
// pattern must use the same :id parameter as the real route registration.
func runHandler(t *testing.T, handler gin.HandlerFunc, method, pattern, target, body string) *httptest.ResponseRecorder {
	t.Helper()
	router := gin.New()
	router.Handle(method, pattern, handler)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(method, target, strings.NewReader(body)))
	return rec
}

func TestBuildLoadsTableFromDatabase(t *testing.T) {
	db, mock := newMockDB(t)
	mock.ExpectQuery("SELECT \\* FROM `services`").WillReturnRows(
		serviceRows("s1", "User", "User", "https://user.example.com/base"),
	)
	mock.ExpectQuery("SELECT \\* FROM `routes`").WillReturnRows(
		sqlmock.NewRows([]string{"id", "service_id", "name", "method", "path", "enabled", "active_case_id"}).
			AddRow("r1", "s1", "list", "get", "/api/list?x=1", true, "c1").
			AddRow("r2", "s1", "disabled", "GET", "/api/disabled", false, "c1").
			AddRow("r3", "s1", "no-case", "GET", "/api/no-case", true, "").
			AddRow("r4", "s1", "foreign-case", "GET", "/api/foreign", true, "c-other").
			AddRow("r5", "s-other", "orphan", "GET", "/api/orphan", true, "c1"),
	)
	mock.ExpectQuery("SELECT \\* FROM `cases`").WillReturnRows(
		caseRows("c1", "ok", 201, `{"Content-Type":"application/json"}`, `{"a":1}`),
	)

	state := &store{db: db}
	if err := state.routes.build(db); err != nil {
		t.Fatalf("build: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}

	table := state.routes.Load()
	if len(table.services) != 1 {
		t.Fatalf("services = %v, want only user", table.services)
	}
	service := table.services["user"]
	if service == nil || service.proxy == nil {
		t.Fatalf("user service not proxied: %+v", service)
	}
	if service.target.String() != "https://user.example.com/base" {
		t.Fatalf("target = %s", service.target)
	}

	// Only r1 is enabled with an active case that belongs to it.
	if got := len(table.mocks); got != 1 {
		t.Fatalf("mock keys = %v, want 1", table.mocks)
	}
	record := table.find(routeKey{"GET", "user", "/api/list"}, "x=1")
	if record == nil {
		t.Fatalf("record for GET /user/api/list?x=1 not found")
	}
	if record.mock.status != 201 || record.mock.body != `{"a":1}` || record.mock.headers["Content-Type"] != "application/json" {
		t.Fatalf("unexpected mock entry: %+v", record.mock)
	}
	if table.find(routeKey{"GET", "user", "/api/list"}, "") != nil {
		t.Fatalf("query-specific route matched request without the query")
	}
}

func TestUpdateServiceRefreshesUpstream(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `services` WHERE code = \\? AND id <> \\?").WillReturnRows(countRows(0))
	mock.ExpectBegin()
	mock.ExpectExec("UPDATE `services` SET `base_url`=\\?,`code`=\\?,`name`=\\? WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `services` WHERE id = \\? ORDER BY `services`\\.`id` LIMIT \\?").WillReturnRows(
		serviceRows("s1", "User", "user", "https://changed.example.com"),
	)
	mock.ExpectQuery("SELECT \\* FROM `routes` WHERE service_id = \\?").WillReturnRows(
		routeRows("r1", "s1", "list", "GET", "/api/list", true, "c1"),
	)
	mock.ExpectQuery("SELECT \\* FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(
		caseRows("c1", "ok", 200, `{}`, "[]"),
	)

	rec := runHandler(t, updateService(state), "PUT", "/services/:id", "/services/s1", `{"name":"User","code":"user","baseUrl":"https://changed.example.com"}`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	if got := state.routes.Load().services["user"].target.Host; got != "changed.example.com" {
		t.Fatalf("upstream not refreshed: %s", got)
	}
	// Existing routes keep their records; only the forwarding target changed.
	if record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, ""); record == nil {
		t.Fatalf("route lost after service update")
	}
}

func TestUpdateServiceCodeRekeysRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `services` WHERE code = \\? AND id <> \\?").WillReturnRows(countRows(0))
	mock.ExpectBegin()
	mock.ExpectExec("UPDATE `services` SET `base_url`=\\?,`code`=\\?,`name`=\\? WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `services` WHERE id = \\? ORDER BY `services`\\.`id` LIMIT \\?").WillReturnRows(
		serviceRows("s1", "User", "members", "https://user.example.com"),
	)
	mock.ExpectQuery("SELECT \\* FROM `routes` WHERE service_id = \\?").WillReturnRows(
		routeRows("r1", "s1", "list", "GET", "/api/list", true, "c1"),
	)
	mock.ExpectQuery("SELECT \\* FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(
		caseRows("c1", "ok", 200, `{}`, "[]"),
	)

	rec := runHandler(t, updateService(state), "PUT", "/services/:id", "/services/s1", `{"name":"User","code":"members","baseUrl":"https://user.example.com"}`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	table := state.routes.Load()
	if _, ok := table.services["user"]; ok {
		t.Fatalf("old service code still present")
	}
	if table.services["members"] == nil {
		t.Fatalf("new service code missing")
	}
	if record := table.find(routeKey{"GET", "user", "/api/list"}, ""); record != nil {
		t.Fatalf("route still keyed under old code: %+v", record)
	}
	if record := table.find(routeKey{"GET", "members", "/api/list"}, ""); record == nil {
		t.Fatalf("route not re-keyed under new code")
	}
}

func TestUpdateRouteRefreshesActiveCase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `services` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE service_id = \\? AND method = \\? AND path = \\? AND id <> \\?").WillReturnRows(countRows(0))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `cases` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectBegin()
	mock.ExpectExec("UPDATE `routes` SET `active_case_id`=\\?,`enabled`=\\?,`method`=\\?,`name`=\\?,`path`=\\?,`service_id`=\\? WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `routes` WHERE id IN \\(\\?\\)").WillReturnRows(
		routeRows("r1", "s1", "list", "GET", "/api/list", true, "c2"),
	)
	mock.ExpectQuery("SELECT \\* FROM `services` WHERE id IN \\(\\?\\)").WillReturnRows(
		serviceRows("s1", "User", "user", "https://user.example.com"),
	)
	mock.ExpectQuery("SELECT \\* FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(
		caseRows("c2", "error", 500, `{"Content-Type":"text/plain"}`, "boom"),
	)

	rec := runHandler(t, updateRoute(state), "PUT", "/routes/:id", "/routes/r1", `{"serviceId":"s1","name":"list","method":"GET","path":"/api/list","enabled":true,"activeCaseId":"c2"}`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, "")
	if record == nil || record.mock.status != 500 || record.mock.body != "boom" || record.mock.headers["Content-Type"] != "text/plain" {
		t.Fatalf("route table not refreshed from new case: %+v", record)
	}
}

func TestUpdateCaseRefreshesOwningRoute(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)
	// r1 currently uses c1 with the "old" body.
	state.routes.current.Store(&routeTable{
		mocks: map[routeKey][]*routeRecord{
			{"GET", "user", "/api/list"}: {{routeID: "r1", serviceID: "s1", mock: &mockEntry{status: 200, headers: map[string]string{}, body: "old"}}},
		},
		services: map[string]*serviceEntry{"user": {id: "s1"}},
	})

	mock.ExpectQuery("SELECT `id` FROM `routes` WHERE active_case_id = \\?").WillReturnRows(idRows("r1"))
	mock.ExpectBegin()
	mock.ExpectExec("UPDATE `cases` SET `name`=\\?,`response_body`=\\?,`response_headers_json`=\\?,`response_status`=\\? WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `routes` WHERE id IN \\(\\?\\)").WillReturnRows(
		routeRows("r1", "s1", "list", "GET", "/api/list", true, "c1"),
	)
	mock.ExpectQuery("SELECT \\* FROM `services` WHERE id IN \\(\\?\\)").WillReturnRows(
		serviceRows("s1", "User", "user", "https://user.example.com"),
	)
	mock.ExpectQuery("SELECT \\* FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(
		caseRows("c1", "renamed", 200, `{"Content-Type":"application/json"}`, "new"),
	)

	rec := runHandler(t, updateCase(state), "PUT", "/cases/:id", "/cases/c1", `{"name":"renamed","responseStatus":200,"responseHeaders":{"Content-Type":"application/json"},"responseBody":"new"}`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, "")
	if record == nil || record.mock.body != "new" {
		t.Fatalf("route table not refreshed after case update: %+v", record)
	}
}

func TestUpdateRouteRejectsUnknownActiveCase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	// Bindings are no lookup table for the active case; only the case must exist.
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `services` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE service_id = \\? AND method = \\? AND path = \\? AND id <> \\?").WillReturnRows(countRows(0))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `cases` WHERE id = \\?").WillReturnRows(countRows(0))

	rec := runHandler(t, updateRoute(state), "PUT", "/routes/:id", "/routes/r1", `{"serviceId":"s1","name":"list","method":"GET","path":"/api/list","enabled":true,"activeCaseId":"c-missing"}`)
	if rec.Code != 400 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
}

func TestReplaceRouteCasesKeepsActiveCase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	// c1 is active on r1 but is left out of the new bindings; the route keeps serving it.
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT `id` FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(idRows("c2"))
	mock.ExpectBegin()
	mock.ExpectExec("DELETE FROM `route_cases` WHERE route_id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("INSERT INTO `route_cases` \\(`route_id`,`case_id`\\) VALUES \\(\\?,\\?\\)").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `cases` WHERE id IN \\(\\?\\)").WillReturnRows(
		caseRows("c2", "error", 500, `{}`, "boom"),
	)

	rec := runHandler(t, replaceRouteCases(state), "PUT", "/routes/:id/cases", "/routes/r1/cases", `["c2"]`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	if record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, ""); record == nil || record.mock.body != "old" {
		t.Fatalf("unbinding the active case changed the route: %+v", record)
	}
	if !strings.Contains(rec.Body.String(), `"name":"error"`) {
		t.Fatalf("response does not list the bound case: %s", rec.Body.String())
	}
}

func TestReplaceRouteCasesRejectsUnknownRoute(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE id = \\?").WillReturnRows(countRows(0))

	rec := runHandler(t, replaceRouteCases(state), "PUT", "/routes/:id/cases", "/routes/r-missing/cases", `["c2"]`)
	if rec.Code != 404 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
}

func TestDeleteCaseClearsActiveRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT `route_id` FROM `route_cases` WHERE case_id = \\?").WillReturnRows(idRows("r1"))
	mock.ExpectBegin()
	mock.ExpectExec("DELETE FROM `cases` WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("UPDATE `routes` SET `active_case_id`=\\? WHERE active_case_id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("DELETE FROM `route_cases` WHERE case_id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("DELETE FROM `scenario_bindings` WHERE case_id = \\?").WillReturnResult(sqlmock.NewResult(0, 0))
	mock.ExpectCommit()
	mock.ExpectQuery("SELECT \\* FROM `routes` WHERE id IN \\(\\?\\)").WillReturnRows(
		routeRows("r1", "s1", "list", "GET", "/api/list", true, ""),
	)
	mock.ExpectQuery("SELECT \\* FROM `services` WHERE id IN \\(\\?\\)").WillReturnRows(
		serviceRows("s1", "User", "user", "https://user.example.com"),
	)

	rec := runHandler(t, deleteCase(state), "DELETE", "/cases/:id", "/cases/c1", "")
	if rec.Code != 204 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	if record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, ""); record != nil {
		t.Fatalf("route still served after its active case was deleted: %+v", record)
	}
}

func TestReplaceBindingsAcceptsUnboundCase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	// c2 is not bound to r1; the binding only has to name an existing case.
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `scenarios` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `cases` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectBegin()
	mock.ExpectExec("DELETE FROM `scenario_bindings` WHERE scenario_id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("INSERT INTO `scenario_bindings` \\(`scenario_id`,`route_id`,`case_id`\\) VALUES \\(\\?,\\?,\\?\\)").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()

	rec := runHandler(t, replaceBindings(state), "PUT", "/scenarios/:id/bindings", "/scenarios/sc1/bindings", `[{"routeId":"r1","caseId":"c2"}]`)
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	if !strings.Contains(rec.Body.String(), `"caseId":"c2"`) {
		t.Fatalf("response does not echo the binding: %s", rec.Body.String())
	}
}

func TestReplaceBindingsRejectsUnknownCase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `scenarios` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `routes` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `cases` WHERE id = \\?").WillReturnRows(countRows(0))

	rec := runHandler(t, replaceBindings(state), "PUT", "/scenarios/:id/bindings", "/scenarios/sc1/bindings", `[{"routeId":"r1","caseId":"c-missing"}]`)
	if rec.Code != 400 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
}

func TestActivateScenarioReloadsTable(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, mock := newMockDB(t)
	state := newTestState(db)

	mock.ExpectQuery("SELECT count\\(\\*\\) FROM `scenarios` WHERE id = \\?").WillReturnRows(countRows(1))
	mock.ExpectQuery("SELECT \\* FROM `scenario_bindings` WHERE scenario_id = \\?").WillReturnRows(
		sqlmock.NewRows([]string{"scenario_id", "route_id", "case_id"}).AddRow("sc1", "r1", "c2"),
	)
	mock.ExpectBegin()
	mock.ExpectExec("UPDATE `routes` SET `active_case_id`=\\? WHERE 1 = 1").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("UPDATE `routes` SET `active_case_id`=\\?,`enabled`=\\? WHERE id = \\?").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	// reload() reads everything back.
	mock.ExpectQuery("SELECT \\* FROM `services`").WillReturnRows(serviceRows("s1", "User", "user", "https://user.example.com"))
	mock.ExpectQuery("SELECT \\* FROM `routes`").WillReturnRows(routeRows("r1", "s1", "list", "GET", "/api/list", true, "c2"))
	mock.ExpectQuery("SELECT \\* FROM `cases`").WillReturnRows(caseRows("c2", "scenario", 201, `{}`, "scenario-body"))

	rec := runHandler(t, activateScenario(state), "POST", "/scenarios/:id/activate", "/scenarios/sc1/activate", "")
	if rec.Code != 200 {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("expectations: %v", err)
	}
	record := state.routes.Load().find(routeKey{"GET", "user", "/api/list"}, "")
	if record == nil || record.mock.body != "scenario-body" || record.mock.status != 201 {
		t.Fatalf("table not reloaded after scenario activation: %+v", record)
	}
}

func TestNewServiceEntryRejectsInvalidBaseURL(t *testing.T) {
	for _, baseURL := range []string{"", "not a url", "/relative", "https://"} {
		entry := newServiceEntry(&Service{ID: "s1", Code: "x", BaseURL: baseURL})
		if entry.proxy != nil {
			t.Fatalf("baseURL %q produced a proxy", baseURL)
		}
	}
	entry := newServiceEntry(&Service{ID: "s1", Code: "x", BaseURL: "http://upstream:8080/prefix"})
	if entry.proxy == nil || entry.target.Path != "/prefix" {
		t.Fatalf("valid baseURL not proxied: %+v", entry)
	}
}

func TestWithClientFoundRows(t *testing.T) {
	cases := map[string]string{
		"root:pw@tcp(127.0.0.1:3306)/mock_server":                       "root:pw@tcp(127.0.0.1:3306)/mock_server?clientFoundRows=true",
		"root:pw@tcp(127.0.0.1:3306)/mock_server?parseTime=True":        "root:pw@tcp(127.0.0.1:3306)/mock_server?parseTime=True&clientFoundRows=true",
		"root:pw@tcp(127.0.0.1:3306)/mock_server?clientFoundRows=false": "root:pw@tcp(127.0.0.1:3306)/mock_server?clientFoundRows=false",
	}
	for dsn, want := range cases {
		if got := withClientFoundRows(dsn); got != want {
			t.Errorf("withClientFoundRows(%q) = %q, want %q", dsn, got, want)
		}
	}
}
