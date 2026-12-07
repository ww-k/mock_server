package server

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/go-sql-driver/mysql"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

var testState *store
var testDatabase string

func TestMain(m *testing.M) {
	loadTestEnv()
	var err error
	baseDSN := os.Getenv("MOCK_SERVER_TEST_DB_DSN")
	if baseDSN == "" {
		baseDSN = os.Getenv("MOCK_SERVER_DB_DSN")
	}
	if baseDSN == "" {
		baseDSN = "root:" + os.Getenv("MOCK_SERVER_DB_PASSWORD") + "@tcp(127.0.0.1:3306)/mock_server?charset=utf8mb4&parseTime=True&loc=Local"
	}
	testDatabase = "mock_server_test_" + time.Now().Format("20060102150405") + "_" + strings.TrimPrefix(newID(""), "-")
	var testDSN string
	testDSN, testAdminDSN, err := testDatabaseDSNs(baseDSN, testDatabase)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	adminDB, err := gorm.Open(mysql.Open(testAdminDSN), &gorm.Config{})
	if err != nil {
		fmt.Fprintln(os.Stderr, "open MySQL admin connection:", err)
		os.Exit(1)
	}
	if err := adminDB.Exec("CREATE DATABASE `" + testDatabase + "`").Error; err != nil {
		fmt.Fprintln(os.Stderr, "create MySQL test database:", err)
		os.Exit(1)
	}
	_ = closeGORMDatabase(adminDB)
	db, err := gorm.Open(mysql.Open(testDSN), &gorm.Config{})
	if err != nil {
		fmt.Fprintln(os.Stderr, "open MySQL test database:", err)
		os.Exit(1)
	}
	if err := db.AutoMigrate(&Service{}, &Route{}, &Case{}, &Scenario{}, &ScenarioBinding{}); err != nil {
		fmt.Fprintln(os.Stderr, "migrate MySQL test database:", err)
		os.Exit(1)
	}
	testState = &store{db: db}
	code := m.Run()
	if sqlDB, err := db.DB(); err == nil {
		_ = sqlDB.Close()
	}
	if adminDB, err := gorm.Open(mysql.Open(testAdminDSN), &gorm.Config{}); err == nil {
		_ = adminDB.Exec("DROP DATABASE IF EXISTS `" + testDatabase + "`")
		_ = closeGORMDatabase(adminDB)
	}
	os.Exit(code)
}

func loadTestEnv() {
	paths := []string{filepath.Join("..", "..", "..", ".env"), filepath.Join("..", "..", ".env"), filepath.Join("..", ".env"), filepath.Join(".", ".env")}
	for _, path := range paths {
		fmt.Fprintf(os.Stderr, "[server-test] checking env file: %s\n", path)
		file, err := os.Open(path)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[server-test] env file unavailable: %v\n", err)
			continue
		}
		defer file.Close()
		loaded := []string{}
		for scanner := bufio.NewScanner(file); scanner.Scan(); {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 && os.Getenv(parts[0]) == "" {
				_ = os.Setenv(parts[0], parts[1])
				loaded = append(loaded, parts[0])
			}
		}
		fmt.Fprintf(os.Stderr, "[server-test] loaded env vars: %v\n", loaded)
		fmt.Fprintf(os.Stderr, "[server-test] password set: %t, DB_DSN set: %t, TEST_DB_DSN set: %t\n", os.Getenv("MOCK_SERVER_DB_PASSWORD") != "", os.Getenv("MOCK_SERVER_DB_DSN") != "", os.Getenv("MOCK_SERVER_TEST_DB_DSN") != "")
		return
	}
	fmt.Fprintln(os.Stderr, "[server-test] no .env file found")
}
func newTestStore(t *testing.T) *store {
	t.Helper()
	tables := []any{&ScenarioBinding{}, &Case{}, &Route{}, &Scenario{}, &Service{}}
	for _, table := range tables {
		if err := testState.db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(table).Error; err != nil {
			t.Fatalf("clear test table %T: %v", table, err)
		}
	}
	return testState
}
func closeGORMDatabase(db *gorm.DB) error {
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}
func testDatabaseDSNs(baseDSN, database string) (string, string, error) {
	mainPart, query := baseDSN, ""
	if index := strings.IndexByte(baseDSN, '?'); index >= 0 {
		mainPart, query = baseDSN[:index], baseDSN[index:]
	}
	slash := strings.LastIndexByte(mainPart, '/')
	if slash <= 0 || slash == len(mainPart)-1 {
		return "", "", fmt.Errorf("MySQL test DSN must include a database name: %s", baseDSN)
	}
	adminDSN := mainPart[:slash] + "/" + query
	return mainPart[:slash+1] + database + query, adminDSN, nil
}
func newTestRouter(t *testing.T, state *store, clientDir string) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	router := gin.New()
	registerHealthRoutes(router)
	registerManagementRoutes(router.Group("/api"), state)
	registerFallbackRoutes(router, state, clientDir)
	return router
}

func performRequest(router http.Handler, method, path, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func decodeJSON(t *testing.T, response *httptest.ResponseRecorder, target any) {
	t.Helper()
	if err := json.Unmarshal(response.Body.Bytes(), target); err != nil {
		t.Fatalf("decode response %q: %v", response.Body.String(), err)
	}
}

func TestHealthAndFallbackRoutes(t *testing.T) {
	clientDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(clientDir, "index.html"), []byte("index page"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(clientDir, "app.js"), []byte("console.log('ok')"), 0o600); err != nil {
		t.Fatal(err)
	}

	router := newTestRouter(t, newTestStore(t), clientDir)

	response := performRequest(router, http.MethodGet, "/api/health", "")
	if response.Code != http.StatusOK || response.Body.String() != `{"status":"ok"}` {
		t.Fatalf("health response = %d %q", response.Code, response.Body.String())
	}

	response = performRequest(router, http.MethodGet, "/app.js", "")
	if response.Code != http.StatusOK || response.Body.String() != "console.log('ok')" {
		t.Fatalf("static file response = %d %q", response.Code, response.Body.String())
	}

	request := httptest.NewRequest(http.MethodGet, "/dashboard", nil)
	request.Header.Set("Accept", "text/html,application/xhtml+xml")
	response = httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Body.String() != "index page" {
		t.Fatalf("HTML fallback response = %d %q", response.Code, response.Body.String())
	}

	response = performRequest(router, http.MethodGet, "/api/unknown", "")
	if response.Code != http.StatusNotFound || response.Body.String() != `{"error":"not found"}` {
		t.Fatalf("unknown API response = %d %q", response.Code, response.Body.String())
	}
}

func TestManagementLifecycleAndScenarioActivation(t *testing.T) {
	state := newTestStore(t)
	router := newTestRouter(t, state, t.TempDir())

	serviceResponse := performRequest(router, http.MethodPost, "/api/services", `{"name":"User service","code":"user","baseUrl":"http://127.0.0.1:1"}`)
	if serviceResponse.Code != http.StatusCreated {
		t.Fatalf("create service status = %d, body = %s", serviceResponse.Code, serviceResponse.Body.String())
	}
	var service Service
	decodeJSON(t, serviceResponse, &service)
	if service.ID == "" || service.Code != "user" {
		t.Fatalf("created service = %+v", service)
	}

	routeResponse := performRequest(router, http.MethodPost, "/api/routes", `{"serviceId":"`+service.ID+`","name":"List users","method":"get","path":"/api/users","enabled":true}`)
	if routeResponse.Code != http.StatusCreated {
		t.Fatalf("create route status = %d, body = %s", routeResponse.Code, routeResponse.Body.String())
	}
	var route Route
	decodeJSON(t, routeResponse, &route)
	if route.Method != http.MethodGet || route.ID == "" {
		t.Fatalf("created route = %+v", route)
	}

	caseResponse := performRequest(router, http.MethodPost, "/api/cases", `{"routeId":"`+route.ID+`","name":"default","responseStatus":201,"responseHeaders":{"X-Mock":"true"},"responseBody":"{\"users\":[]}"}`)
	if caseResponse.Code != http.StatusCreated {
		t.Fatalf("create case status = %d, body = %s", caseResponse.Code, caseResponse.Body.String())
	}
	var mockCase Case
	decodeJSON(t, caseResponse, &mockCase)
	if mockCase.ID == "" || mockCase.ResponseHeaders["X-Mock"] != "true" {
		t.Fatalf("created case = %+v", mockCase)
	}

	scenarioResponse := performRequest(router, http.MethodPost, "/api/scenarios", `{"name":"Default scenario","description":"baseline"}`)
	if scenarioResponse.Code != http.StatusCreated {
		t.Fatalf("create scenario status = %d, body = %s", scenarioResponse.Code, scenarioResponse.Body.String())
	}
	var scenario Scenario
	decodeJSON(t, scenarioResponse, &scenario)

	bindingResponse := performRequest(router, http.MethodPut, "/api/scenarios/"+scenario.ID+"/bindings", `[{"routeId":"`+route.ID+`","caseId":"`+mockCase.ID+`"}]`)
	if bindingResponse.Code != http.StatusOK {
		t.Fatalf("replace bindings status = %d, body = %s", bindingResponse.Code, bindingResponse.Body.String())
	}

	activateResponse := performRequest(router, http.MethodPost, "/api/scenarios/"+scenario.ID+"/activate", "")
	if activateResponse.Code != http.StatusOK {
		t.Fatalf("activate scenario status = %d, body = %s", activateResponse.Code, activateResponse.Body.String())
	}

	var activatedRoute Route
	if err := state.db.First(&activatedRoute, "id = ?", route.ID).Error; err != nil {
		t.Fatal(err)
	}
	if !activatedRoute.Enabled || activatedRoute.ActiveCaseID != mockCase.ID {
		t.Fatalf("activated route = %+v", activatedRoute)
	}

	response := performRequest(router, http.MethodGet, "/user/api/users", "")
	if response.Code != http.StatusCreated || response.Body.String() != `{"users":[]}` || response.Header().Get("X-Mock") != "true" {
		t.Fatalf("mock response = %d %q headers=%v", response.Code, response.Body.String(), response.Header())
	}
}

func TestManagementValidationAndFiltering(t *testing.T) {
	state := newTestStore(t)
	router := newTestRouter(t, state, t.TempDir())

	response := performRequest(router, http.MethodPost, "/api/services", `{"name":"Invalid","code":"bad code","baseUrl":"http://example.com"}`)
	if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "code may contain") {
		t.Fatalf("invalid service response = %d %q", response.Code, response.Body.String())
	}

	service := Service{ID: "service-user", Name: "User", Code: "user", BaseURL: "http://example.com"}
	if err := state.db.Create(&service).Error; err != nil {
		t.Fatal(err)
	}
	for _, route := range []Route{
		{ID: "route-get", ServiceID: service.ID, Name: "List users", Method: "GET", Path: "/users", Enabled: true},
		{ID: "route-post", ServiceID: service.ID, Name: "Create user", Method: "POST", Path: "/users", Enabled: false},
	} {
		if err := state.db.Create(&route).Error; err != nil {
			t.Fatal(err)
		}
	}

	response = performRequest(router, http.MethodGet, "/api/routes?serviceId=service-user&method=get&enabled=true&q=List", "")
	if response.Code != http.StatusOK {
		t.Fatalf("filtered routes status = %d, body = %s", response.Code, response.Body.String())
	}
	var routes []Route
	decodeJSON(t, response, &routes)
	if len(routes) != 1 || routes[0].ID != "route-get" {
		t.Fatalf("filtered routes = %+v", routes)
	}

	response = performRequest(router, http.MethodPost, "/api/routes", `{"serviceId":"service-user","name":"Duplicate","method":"GET","path":"/users"}`)
	if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "route already exists") {
		t.Fatalf("duplicate route response = %d %q", response.Code, response.Body.String())
	}
}

func TestProxyForwardsUnmatchedRequestsAndPreservesQuery(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if request.URL.Path != "/v1/users" || request.URL.RawQuery != "page=2" {
			t.Errorf("upstream request = %s?%s", request.URL.Path, request.URL.RawQuery)
		}
		writer.Header().Set("X-Upstream", "true")
		writer.WriteHeader(http.StatusAccepted)
		_, _ = io.WriteString(writer, "upstream response")
	}))
	defer upstream.Close()

	state := newTestStore(t)
	if err := state.db.Create(&Service{ID: "service-user", Name: "User", Code: "user", BaseURL: upstream.URL + "/v1"}).Error; err != nil {
		t.Fatal(err)
	}
	router := newTestRouter(t, state, t.TempDir())

	response := performRequest(router, http.MethodGet, "/user/users?page=2", "")
	if response.Code != http.StatusAccepted || response.Body.String() != "upstream response" || response.Header().Get("X-Upstream") != "true" {
		t.Fatalf("proxy response = %d %q headers=%v", response.Code, response.Body.String(), response.Header())
	}
}

func TestUtilityFunctions(t *testing.T) {
	if !acceptsHTML("application/json, text/html; q=0.8") {
		t.Fatal("acceptsHTML should accept a text/html media type")
	}
	if acceptsHTML("application/json") {
		t.Fatal("acceptsHTML should reject a non-HTML media type")
	}

	item := Case{ResponseHeaders: map[string]string{"X-Test": "ok"}}
	if err := prepareCase(&item); err != nil {
		t.Fatal(err)
	}
	item.ResponseHeaders = nil
	hydrateCase(&item)
	if item.ResponseHeaders["X-Test"] != "ok" {
		t.Fatalf("hydrated headers = %+v", item.ResponseHeaders)
	}
}
