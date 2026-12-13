package server

import (
	"net/http/httputil"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"

	"gorm.io/gorm"
)

// The in-memory route table is the hot path for proxied requests. It is
// loaded once from the database at startup and kept in sync by the
// management API, so serving a mock or forwarding to an upstream never
// queries the database.

type mockEntry struct {
	status  int
	headers map[string]string
	body    string
}

type serviceEntry struct {
	id     string
	target *url.URL
	proxy  *httputil.ReverseProxy
}

type routeKey struct {
	method string
	code   string
	path   string
}

// routeRecord is one enabled route with an active case. Its mock response is
// fully precomputed; only the raw query filter is evaluated per request.
type routeRecord struct {
	routeID   string
	serviceID string
	path      string
	rawQuery  string
	mock      *mockEntry
}

// routeTable is an immutable snapshot. Readers load it once per request and
// never lock; writers copy the maps they change and publish the new snapshot
// with atomic.Pointer.Store.
type routeTable struct {
	mocks    map[routeKey][]*routeRecord
	services map[string]*serviceEntry
}

type routeIndex struct {
	current atomic.Pointer[routeTable]
	mu      sync.Mutex
}

func (index *routeIndex) Load() *routeTable {
	if table := index.current.Load(); table != nil {
		return table
	}
	return &routeTable{mocks: map[routeKey][]*routeRecord{}, services: map[string]*serviceEntry{}}
}

// build loads services, routes and cases from the database and publishes
// the initial table.
func (index *routeIndex) build(db *gorm.DB) error {
	table, err := loadRouteTable(db)
	if err != nil {
		return err
	}
	index.current.Store(table)
	return nil
}

func loadRouteTable(db *gorm.DB) (*routeTable, error) {
	var services []Service
	var routes []Route
	var cases []Case
	if err := db.Find(&services).Error; err != nil {
		return nil, err
	}
	if err := db.Find(&routes).Error; err != nil {
		return nil, err
	}
	if err := db.Find(&cases).Error; err != nil {
		return nil, err
	}

	casesByID := make(map[string]*Case, len(cases))
	for i := range cases {
		hydrateCase(&cases[i])
		casesByID[cases[i].ID] = &cases[i]
	}
	servicesByID := make(map[string]*Service, len(services))
	table := &routeTable{
		mocks:    make(map[routeKey][]*routeRecord, len(routes)),
		services: make(map[string]*serviceEntry, len(services)),
	}
	for i := range services {
		service := &services[i]
		servicesByID[service.ID] = service
		table.services[strings.ToLower(service.Code)] = newServiceEntry(service)
	}
	for i := range routes {
		route := &routes[i]
		record := buildRouteRecord(route, servicesByID, casesByID)
		if record == nil {
			continue
		}
		key := routeKey{strings.ToUpper(route.Method), strings.ToLower(servicesByID[route.ServiceID].Code), record.path}
		table.mocks[key] = append(table.mocks[key], record)
	}
	return table, nil
}

// update serializes writers, hands a copy of the current snapshot to build,
// and publishes the result. Readers keep using the previous snapshot until
// the swap. Mock buckets are copied because appending to them must not write
// into a snapshot that readers still hold.
func (index *routeIndex) update(build func(next *routeTable)) {
	index.mu.Lock()
	defer index.mu.Unlock()
	current := index.Load()
	next := &routeTable{
		mocks:    make(map[routeKey][]*routeRecord, len(current.mocks)),
		services: make(map[string]*serviceEntry, len(current.services)),
	}
	for key, bucket := range current.mocks {
		next.mocks[key] = append([]*routeRecord(nil), bucket...)
	}
	for key, value := range current.services {
		next.services[key] = value
	}
	build(next)
	index.current.Store(next)
}

func newRouteRecord(route *Route, serviceID string, parsed *url.URL, mockCase *Case) *routeRecord {
	return &routeRecord{
		routeID:   route.ID,
		serviceID: serviceID,
		path:      parsed.Path,
		rawQuery:  parsed.RawQuery,
		mock:      newMockEntry(mockCase),
	}
}

func newMockEntry(mockCase *Case) *mockEntry {
	headers := make(map[string]string, len(mockCase.ResponseHeaders))
	for key, value := range mockCase.ResponseHeaders {
		headers[key] = value
	}
	return &mockEntry{status: mockCase.ResponseStatus, headers: headers, body: mockCase.ResponseBody}
}

func newServiceEntry(service *Service) *serviceEntry {
	entry := &serviceEntry{id: service.ID}
	target, err := url.Parse(service.BaseURL)
	if err != nil || target.Scheme == "" || target.Host == "" {
		return entry
	}
	entry.target = target
	entry.proxy = newReverseProxy(target, sharedTransport)
	return entry
}

// find returns the record matching key and the request's raw query.
func (t *routeTable) find(key routeKey, rawQuery string) *routeRecord {
	for _, record := range t.mocks[key] {
		if record.rawQuery == "" || record.rawQuery == rawQuery {
			return record
		}
	}
	return nil
}

// removeRoute drops every record that belongs to routeID.
func (t *routeTable) removeRoute(routeID string) {
	for key, bucket := range t.mocks {
		kept := bucket[:0]
		for _, record := range bucket {
			if record.routeID != routeID {
				kept = append(kept, record)
			}
		}
		if len(kept) == 0 {
			delete(t.mocks, key)
		} else {
			t.mocks[key] = kept
		}
	}
}

func (t *routeTable) removeService(serviceID string) {
	for key, bucket := range t.mocks {
		kept := bucket[:0]
		for _, record := range bucket {
			if record.serviceID != serviceID {
				kept = append(kept, record)
			}
		}
		if len(kept) == 0 {
			delete(t.mocks, key)
		} else {
			t.mocks[key] = kept
		}
	}
	for key, entry := range t.services {
		if entry.id == serviceID {
			delete(t.services, key)
		}
	}
}

// Refresh hooks used by the management API after a successful write. Each one
// re-reads the affected rows from the database so the table always mirrors
// what was committed.

// refreshService republishes the service's code -> upstream mapping and
// re-keys the service's routes, since their key embeds the service code.
func (state *store) refreshService(serviceID string) error {
	var service Service
	if err := state.db.First(&service, "id = ?", serviceID).Error; err != nil {
		return err
	}
	var routes []Route
	if err := state.db.Where("service_id = ?", serviceID).Find(&routes).Error; err != nil {
		return err
	}
	cases, err := state.loadCases(activeCaseIDs(routes))
	if err != nil {
		return err
	}
	services := map[string]*Service{service.ID: &service}
	code := strings.ToLower(service.Code)
	entry := newServiceEntry(&service)

	state.routes.update(func(next *routeTable) {
		for key, existing := range next.services {
			if existing.id == serviceID {
				delete(next.services, key)
			}
		}
		for _, route := range routes {
			next.removeRoute(route.ID)
		}
		next.services[code] = entry
		for i := range routes {
			if record := buildRouteRecord(&routes[i], services, cases); record != nil {
				key := routeKey{strings.ToUpper(routes[i].Method), code, record.path}
				next.mocks[key] = append(next.mocks[key], record)
			}
		}
	})
	return nil
}

// refreshRoute rebuilds the record for one route from the database.
func (state *store) refreshRoute(routeID string) error {
	return state.refreshRoutes([]string{routeID})
}

// routesUsingCase returns the IDs of routes whose active case is caseID.
func (state *store) routesUsingCase(caseID string) ([]string, error) {
	var ids []string
	if err := state.db.Model(&Route{}).Where("active_case_id = ?", caseID).Pluck("id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

// routesBoundToCase returns the IDs of routes bound to caseID, whether or not
// the case is currently active on them.
func (state *store) routesBoundToCase(caseID string) ([]string, error) {
	var ids []string
	if err := state.db.Model(&RouteCase{}).Where("case_id = ?", caseID).Pluck("route_id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

// refreshRoutes rebuilds the records of the given routes, loading the
// affected services and cases in one query each.
func (state *store) refreshRoutes(routeIDs []string) error {
	if len(routeIDs) == 0 {
		return nil
	}
	routeIDs = uniqueStrings(routeIDs)
	var routes []Route
	if err := state.db.Where("id IN ?", routeIDs).Find(&routes).Error; err != nil {
		return err
	}
	services, err := state.loadServices(serviceIDsOf(routes))
	if err != nil {
		return err
	}
	cases, err := state.loadCases(activeCaseIDs(routes))
	if err != nil {
		return err
	}

	records := make(map[string]*routeRecord, len(routes))
	for i := range routes {
		if record := buildRouteRecord(&routes[i], services, cases); record != nil {
			records[routes[i].ID] = record
		}
	}
	state.routes.update(func(next *routeTable) {
		for _, id := range routeIDs {
			next.removeRoute(id)
		}
		for i := range routes {
			if record := records[routes[i].ID]; record != nil {
				service := services[routes[i].ServiceID]
				key := routeKey{strings.ToUpper(routes[i].Method), strings.ToLower(service.Code), record.path}
				next.mocks[key] = append(next.mocks[key], record)
			}
		}
	})
	return nil
}

func serviceIDsOf(routes []Route) []string {
	result := make([]string, 0, len(routes))
	for i := range routes {
		result = append(result, routes[i].ServiceID)
	}
	return result
}

// activeCaseIDs returns the distinct active case ids of the routes, skipping
// routes without one.
func activeCaseIDs(routes []Route) []string {
	result := make([]string, 0, len(routes))
	for i := range routes {
		if routes[i].ActiveCaseID != "" {
			result = append(result, routes[i].ActiveCaseID)
		}
	}
	return result
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}

func (state *store) loadServices(ids []string) (map[string]*Service, error) {
	result := map[string]*Service{}
	if len(ids) == 0 {
		return result, nil
	}
	var items []Service
	if err := state.db.Where("id IN ?", ids).Find(&items).Error; err != nil {
		return nil, err
	}
	for i := range items {
		result[items[i].ID] = &items[i]
	}
	return result, nil
}

func (state *store) loadCases(ids []string) (map[string]*Case, error) {
	result := map[string]*Case{}
	if len(ids) == 0 {
		return result, nil
	}
	var items []Case
	if err := state.db.Where("id IN ?", ids).Find(&items).Error; err != nil {
		return nil, err
	}
	for i := range items {
		hydrateCase(&items[i])
		result[items[i].ID] = &items[i]
	}
	return result, nil
}

// buildRouteRecord returns the table record for an enabled route with an
// existing active case, or nil when the route should not be served as a
// mock. The active case is checked against the cases table on write, so the
// hot path only needs to look the case up.
func buildRouteRecord(route *Route, services map[string]*Service, cases map[string]*Case) *routeRecord {
	if !route.Enabled || route.ActiveCaseID == "" {
		return nil
	}
	service, ok := services[route.ServiceID]
	if !ok {
		return nil
	}
	mockCase, ok := cases[route.ActiveCaseID]
	if !ok {
		return nil
	}
	parsed, err := url.Parse(route.Path)
	if err != nil {
		return nil
	}
	return newRouteRecord(route, service.ID, parsed, mockCase)
}

// dropRoute removes a single route's record.
func (state *store) dropRoute(routeID string) {
	state.routes.update(func(next *routeTable) { next.removeRoute(routeID) })
}

// dropService removes a service together with every record of its routes.
func (state *store) dropService(serviceID string) {
	state.routes.update(func(next *routeTable) { next.removeService(serviceID) })
}

// reload rebuilds the whole table from the database. It is used after bulk
// changes such as activating a scenario.
func (state *store) reload() error {
	table, err := loadRouteTable(state.db)
	if err != nil {
		return err
	}
	state.routes.update(func(next *routeTable) {
		next.mocks = table.mocks
		next.services = table.services
	})
	return nil
}
