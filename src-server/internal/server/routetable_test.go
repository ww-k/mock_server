package server

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestSplitServicePath(t *testing.T) {
	cases := []struct {
		path      string
		code      string
		remainder string
		ok        bool
	}{
		{"/user/api/list", "user", "/api/list", true},
		{"/user/api/list/", "user", "/api/list/", true},
		{"/user/", "user", "/", true},
		{"/user", "", "", false},
		{"/", "", "", false},
		{"", "", "", false},
	}
	for _, tc := range cases {
		code, remainder, ok := splitServicePath(tc.path)
		if code != tc.code || remainder != tc.remainder || ok != tc.ok {
			t.Errorf("splitServicePath(%q) = (%q, %q, %v), want (%q, %q, %v)",
				tc.path, code, remainder, ok, tc.code, tc.remainder, tc.ok)
		}
	}
}

func TestFindMatchesMethodCodePathAndQuery(t *testing.T) {
	table := &routeTable{mocks: map[routeKey][]*routeRecord{}}
	get := routeKey{"GET", "user", "/api/list"}
	table.mocks[get] = []*routeRecord{
		{routeID: "r-query", rawQuery: "page=1", mock: &mockEntry{status: 200, headers: map[string]string{}, body: "query"}},
		{routeID: "r-any", mock: &mockEntry{status: 200, headers: map[string]string{}, body: "any"}},
	}

	if got := table.find(get, "page=1"); got == nil || got.mock.body != "query" {
		t.Fatalf("find with matching query = %+v, want query record", got)
	}
	if got := table.find(get, "other=1"); got == nil || got.mock.body != "any" {
		t.Fatalf("find with non-matching query = %+v, want any record", got)
	}
	if got := table.find(routeKey{"PUT", "user", "/api/list"}, ""); got != nil {
		t.Fatalf("find with wrong method = %+v, want nil", got)
	}
	if got := table.find(routeKey{"GET", "billing", "/api/list"}, ""); got != nil {
		t.Fatalf("find with wrong service = %+v, want nil", got)
	}
}

func TestRemoveRouteAndService(t *testing.T) {
	table := &routeTable{
		mocks: map[routeKey][]*routeRecord{
			{"GET", "user", "/a"}: {{routeID: "r1", serviceID: "s1"}, {routeID: "r2", serviceID: "s2"}},
			{"GET", "user", "/b"}: {{routeID: "r1", serviceID: "s1"}},
		},
		services: map[string]*serviceEntry{"user": {id: "s1"}, "billing": {id: "s2"}},
	}
	table.removeRoute("r1")
	bucket := table.mocks[routeKey{"GET", "user", "/a"}]
	if len(bucket) != 1 || bucket[0].routeID != "r2" {
		t.Fatalf("removeRoute left wrong bucket: %+v", bucket)
	}
	if _, ok := table.mocks[routeKey{"GET", "user", "/b"}]; ok {
		t.Fatalf("removeRoute did not delete the emptied bucket")
	}

	table.removeService("s2")
	if _, ok := table.mocks[routeKey{"GET", "user", "/a"}]; ok {
		t.Fatalf("removeService did not remove the service's records")
	}
	if _, ok := table.services["billing"]; ok {
		t.Fatalf("removeService did not remove the service entry")
	}
	if _, ok := table.services["user"]; !ok {
		t.Fatalf("removeService removed an unrelated service")
	}
}

func TestUpdatePublishesNewSnapshotWithoutMutatingCurrent(t *testing.T) {
	index := &routeIndex{}
	index.current.Store(&routeTable{
		mocks:    map[routeKey][]*routeRecord{{"GET", "user", "/a"}: {{routeID: "r1"}}},
		services: map[string]*serviceEntry{"user": {id: "s1"}},
	})
	before := index.Load()

	index.update(func(next *routeTable) {
		key := routeKey{"GET", "user", "/a"}
		next.mocks[key] = append(next.mocks[key], &routeRecord{routeID: "r2"})
		next.services["billing"] = &serviceEntry{id: "s2"}
	})

	if len(before.mocks[routeKey{"GET", "user", "/a"}]) != 1 {
		t.Fatalf("previous snapshot was mutated")
	}
	if _, ok := before.services["billing"]; ok {
		t.Fatalf("previous snapshot services were mutated")
	}
	after := index.Load()
	if len(after.mocks[routeKey{"GET", "user", "/a"}]) != 2 {
		t.Fatalf("new snapshot bucket length = %d, want 2", len(after.mocks[routeKey{"GET", "user", "/a"}]))
	}
	if _, ok := after.services["billing"]; !ok {
		t.Fatalf("new snapshot is missing the added service")
	}
}

// Writers run under a mutex and readers are lock free; this makes sure the
// snapshot a reader holds is never modified by a concurrent writer.
func TestConcurrentUpdateAndRead(t *testing.T) {
	index := &routeIndex{}
	index.current.Store(&routeTable{mocks: map[routeKey][]*routeRecord{}, services: map[string]*serviceEntry{}})
	key := routeKey{"GET", "user", "/a"}
	index.update(func(next *routeTable) {
		next.mocks[key] = []*routeRecord{{routeID: "r0", mock: &mockEntry{status: 200, headers: map[string]string{}, body: ""}}}
	})

	done := make(chan struct{})
	go func() {
		defer close(done)
		for i := 0; i < 500; i++ {
			index.update(func(next *routeTable) {
				next.mocks[key] = append(next.mocks[key], &routeRecord{routeID: "r-more", mock: &mockEntry{}})
			})
		}
	}()

	var last *routeTable
	for last == nil || len(last.mocks[key]) < 500 {
		table := index.Load()
		if record := table.find(key, ""); record == nil || record.routeID != "r0" {
			t.Fatalf("reader observed a snapshot without the first record: %+v", record)
		}
		last = table
	}
	<-done
}

func TestProxyRequestServesMockThenForwards(t *testing.T) {
	gin.SetMode(gin.TestMode)

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Upstream-Host", r.Host)
		_, _ = io.WriteString(w, "upstream:"+r.URL.Path+"?"+r.URL.RawQuery)
	}))
	defer upstream.Close()
	upstreamURL, _ := url.Parse(upstream.URL)

	state := &store{}
	state.routes.current.Store(&routeTable{
		mocks: map[routeKey][]*routeRecord{
			{"GET", "user", "/api/list"}: {{
				routeID: "r1", serviceID: "s1",
				mock: &mockEntry{status: 200, headers: map[string]string{"Content-Type": "application/json"}, body: "[]"},
			}},
		},
		services: map[string]*serviceEntry{
			"user": {id: "s1", target: upstreamURL, proxy: newReverseProxy(upstreamURL, http.DefaultTransport)},
		},
	})

	router := gin.New()
	router.NoRoute(func(c *gin.Context) {
		if !proxyRequest(c, state) {
			c.String(http.StatusNotFound, "fallback")
		}
	})
	server := httptest.NewServer(router)
	defer server.Close()

	tests := []struct {
		method, path string
		wantStatus   int
		wantBody     string
		wantHeader   string
	}{
		{"GET", "/user/api/list", 200, "[]", "application/json"},
		{"POST", "/user/api/list", 200, "upstream:/api/list?", ""},
		{"GET", "/user/api/other?x=1", 200, "upstream:/api/other?x=1", upstreamURL.Host},
		{"GET", "/unknown/api/list", 404, "fallback", ""},
		{"GET", "/user", 404, "fallback", ""},
	}
	client := &http.Client{}
	for _, tc := range tests {
		req, _ := http.NewRequest(tc.method, server.URL+tc.path, nil)
		resp, err := client.Do(req)
		if err != nil {
			t.Fatalf("%s %s: %v", tc.method, tc.path, err)
		}
		body, _ := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if resp.StatusCode != tc.wantStatus {
			t.Errorf("%s %s status = %d, want %d", tc.method, tc.path, resp.StatusCode, tc.wantStatus)
		}
		if string(body) != tc.wantBody {
			t.Errorf("%s %s body = %q, want %q", tc.method, tc.path, body, tc.wantBody)
		}
		if tc.wantHeader != "" {
			got := resp.Header.Get("Content-Type")
			if strings.HasPrefix(tc.wantBody, "upstream:") {
				got = resp.Header.Get("X-Upstream-Host")
			}
			if got != tc.wantHeader {
				t.Errorf("%s %s header = %q, want %q", tc.method, tc.path, got, tc.wantHeader)
			}
		}
	}
}

func buildBenchmarkState(routes int) (*store, *httptest.Server) {
	gin.SetMode(gin.TestMode)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	upstreamURL, _ := url.Parse(upstream.URL)
	mocks := make(map[routeKey][]*routeRecord, routes)
	for i := 0; i < routes; i++ {
		key := routeKey{"GET", "user", "/api/list/" + strconv.Itoa(i)}
		mocks[key] = []*routeRecord{{routeID: "r" + strconv.Itoa(i), serviceID: "s1", path: key.path, mock: &mockEntry{status: 200, headers: map[string]string{}, body: "[]"}}}
	}
	state := &store{}
	state.routes.current.Store(&routeTable{
		mocks:    mocks,
		services: map[string]*serviceEntry{"user": {id: "s1", target: upstreamURL, proxy: newReverseProxy(upstreamURL, sharedTransport)}},
	})
	return state, upstream
}

func BenchmarkProxyRequestMockHit(b *testing.B) {
	state, upstream := buildBenchmarkState(200)
	defer upstream.Close()
	router := gin.New()
	router.NoRoute(func(c *gin.Context) { proxyRequest(c, state) })
	server := httptest.NewServer(router)
	defer server.Close()
	client := &http.Client{}
	b.ResetTimer()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			resp, err := client.Get(server.URL + "/user/api/list/42")
			if err != nil {
				b.Fatal(err)
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
		}
	})
}

func BenchmarkProxyRequestInProcess(b *testing.B) {
	state, upstream := buildBenchmarkState(200)
	defer upstream.Close()
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.NoRoute(func(c *gin.Context) { proxyRequest(c, state) })
	b.ResetTimer()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, httptest.NewRequest("GET", "/user/api/list/42", nil))
			if rec.Code != 200 {
				b.Fatalf("status = %d", rec.Code)
			}
		}
	})
}
