package server

import (
	"errors"
	"net/url"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

var codePattern = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

// registerManagementRoutes is mounted by Run under /api.
func registerManagementRoutes(api *gin.RouterGroup, state *store) {
	registerServiceRoutes(api, state)
	registerRouteRoutes(api, state)
	registerCaseRoutes(api, state)
	registerScenarioRoutes(api, state)
}

func registerServiceRoutes(api *gin.RouterGroup, state *store) {
	api.GET("/services", listServices(state))
	api.POST("/services", createService(state))
	api.GET("/services/:id", getByID[Service](state))
	api.PUT("/services/:id", updateService(state))
	api.DELETE("/services/:id", deleteService(state))
}

func registerRouteRoutes(api *gin.RouterGroup, state *store) {
	api.GET("/routes", listRoutes(state))
	api.POST("/routes", createRoute(state))
	api.GET("/routes/:id", getByID[Route](state))
	api.PUT("/routes/:id", updateRoute(state))
	api.DELETE("/routes/:id", deleteRoute(state))
	api.GET("/routes/:id/cases", listRouteCases(state))
	api.PUT("/routes/:id/cases", replaceRouteCases(state))
}

func registerCaseRoutes(api *gin.RouterGroup, state *store) {
	api.GET("/cases", listCases(state))
	api.POST("/cases", createCase(state))
	api.GET("/cases/:id", getCase(state))
	api.PUT("/cases/:id", updateCase(state))
	api.DELETE("/cases/:id", deleteCase(state))
}

func registerScenarioRoutes(api *gin.RouterGroup, state *store) {
	api.GET("/scenarios", listScenarios(state))
	api.POST("/scenarios", createScenario(state))
	api.GET("/scenarios/:id", getByID[Scenario](state))
	api.PUT("/scenarios/:id", updateScenario(state))
	api.DELETE("/scenarios/:id", deleteScenario(state))
	api.GET("/scenarios/:id/bindings", listBindings(state))
	api.PUT("/scenarios/:id/bindings", replaceBindings(state))
	api.POST("/scenarios/:id/activate", activateScenario(state))
}

func listServices(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []Service
		if err := state.db.Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, items)
	}
}

func createService(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Service
		if !decode(c, &item) {
			return
		}
		if err := validateService(item, "", state); err != nil {
			fail(c, err)
			return
		}
		item.ID = newID("service")
		if err := state.db.Create(&item).Error; err != nil {
			fail(c, err)
			return
		}
		if err := state.refreshService(item.ID); err != nil {
			fail(c, err)
			return
		}
		c.JSON(201, item)
	}
}

func updateService(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Service
		if !decode(c, &item) {
			return
		}
		id := c.Param("id")
		if err := validateService(item, id, state); err != nil {
			fail(c, err)
			return
		}
		item.ID = id
		result := state.db.Model(&Service{}).Where("id = ?", id).Updates(map[string]any{
			"name": item.Name, "code": item.Code, "base_url": item.BaseURL,
		})
		if result.Error != nil {
			fail(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			missing(c)
			return
		}
		if err := state.refreshService(id); err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, item)
	}
}

func deleteService(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var count int64
		state.db.Model(&Service{}).Where("id = ?", id).Count(&count)
		if count == 0 {
			missing(c)
			return
		}
		err := state.db.Transaction(func(tx *gorm.DB) error {
			// Cases are shared across routes, so only the bindings go away.
			var routeIDs []string
			if err := tx.Model(&Route{}).Where("service_id = ?", id).Pluck("id", &routeIDs).Error; err != nil {
				return err
			}
			if len(routeIDs) > 0 {
				if err := tx.Where("route_id IN ?", routeIDs).Delete(&RouteCase{}).Error; err != nil {
					return err
				}
				if err := tx.Where("route_id IN ?", routeIDs).Delete(&ScenarioBinding{}).Error; err != nil {
					return err
				}
			}
			if err := tx.Where("service_id = ?", id).Delete(&Route{}).Error; err != nil {
				return err
			}
			return tx.Delete(&Service{}, "id = ?", id).Error
		})
		if err != nil {
			fail(c, err)
			return
		}
		state.dropService(id)
		c.Status(204)
	}
}

func listRoutes(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []Route
		query := state.db
		if value := c.Query("serviceId"); value != "" {
			query = query.Where("service_id = ?", value)
		}
		if value := c.Query("method"); value != "" {
			query = query.Where("method = ?", strings.ToUpper(value))
		}
		if value := c.Query("enabled"); value != "" {
			query = query.Where("enabled = ?", value == "true")
		}
		if value := c.Query("q"); value != "" {
			like := "%" + value + "%"
			query = query.Where("name LIKE ? OR path LIKE ?", like, like)
		}
		if err := query.Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, items)
	}
}

func createRoute(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Route
		if !decode(c, &item) {
			return
		}
		if err := validateRoute(item, "", state); err != nil {
			fail(c, err)
			return
		}
		item.ID = newID("route")
		item.Method = strings.ToUpper(item.Method)
		if err := state.db.Create(&item).Error; err != nil {
			fail(c, err)
			return
		}
		if err := state.refreshRoute(item.ID); err != nil {
			fail(c, err)
			return
		}
		c.JSON(201, item)
	}
}

func updateRoute(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Route
		if !decode(c, &item) {
			return
		}
		id := c.Param("id")
		if err := validateRoute(item, id, state); err != nil {
			fail(c, err)
			return
		}
		item.ID = id
		item.Method = strings.ToUpper(item.Method)
		result := state.db.Model(&Route{}).Where("id = ?", id).Updates(map[string]any{
			"service_id": item.ServiceID, "name": item.Name, "method": item.Method,
			"path": item.Path, "enabled": item.Enabled, "active_case_id": item.ActiveCaseID,
		})
		if result.Error != nil {
			fail(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			missing(c)
			return
		}
		if err := state.refreshRoute(id); err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, item)
	}
}

func deleteRoute(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		if result := state.db.Delete(&Route{}, "id = ?", id); result.Error != nil {
			fail(c, result.Error)
			return
		} else if result.RowsAffected == 0 {
			missing(c)
			return
		}
		// Cases outlive their routes; only the bindings are removed.
		err := state.db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Where("route_id = ?", id).Delete(&RouteCase{}).Error; err != nil {
				return err
			}
			return tx.Where("route_id = ?", id).Delete(&ScenarioBinding{}).Error
		})
		if err != nil {
			fail(c, err)
			return
		}
		state.dropRoute(id)
		c.Status(204)
	}
}

// listRouteCases returns the cases bound to a route.
func listRouteCases(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var count int64
		state.db.Model(&Route{}).Where("id = ?", id).Count(&count)
		if count == 0 {
			missing(c)
			return
		}
		var items []Case
		if err := state.db.Joins("JOIN route_cases ON route_cases.case_id = cases.id").Where("route_cases.route_id = ?", id).Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		hydrateCases(items)
		c.JSON(200, items)
	}
}

// replaceRouteCases replaces the whole set of cases bound to a route. The
// active case must be part of the new set, so it is cleared when it is not.
func replaceRouteCases(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var route Route
		if err := state.db.First(&route, "id = ?", id).Error; err != nil {
			missing(c)
			return
		}
		var caseIDs []string
		if !decode(c, &caseIDs) {
			return
		}
		caseIDs = uniqueStrings(caseIDs)
		var known []string
		if len(caseIDs) > 0 {
			if err := state.db.Model(&Case{}).Where("id IN ?", caseIDs).Pluck("id", &known).Error; err != nil {
				fail(c, err)
				return
			}
		}
		if len(known) != len(caseIDs) {
			fail(c, errors.New("case not found"))
			return
		}
		bindings := make([]RouteCase, 0, len(caseIDs))
		for _, caseID := range caseIDs {
			bindings = append(bindings, RouteCase{RouteID: id, CaseID: caseID})
		}
		clearActive := route.ActiveCaseID != "" && !containsString(caseIDs, route.ActiveCaseID)
		err := state.db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Where("route_id = ?", id).Delete(&RouteCase{}).Error; err != nil {
				return err
			}
			if len(bindings) > 0 {
				if err := tx.Create(&bindings).Error; err != nil {
					return err
				}
			}
			if clearActive {
				return tx.Model(&Route{}).Where("id = ?", id).Update("active_case_id", "").Error
			}
			return nil
		})
		if err != nil {
			fail(c, err)
			return
		}
		if clearActive {
			if err := state.refreshRoute(id); err != nil {
				fail(c, err)
				return
			}
		}
		var items []Case
		if len(caseIDs) > 0 {
			if err := state.db.Where("id IN ?", caseIDs).Find(&items).Error; err != nil {
				fail(c, err)
				return
			}
		}
		hydrateCases(items)
		c.JSON(200, items)
	}
}

func containsString(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

func listCases(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []Case
		query := state.db
		if value := c.Query("routeId"); value != "" {
			query = query.Joins("JOIN route_cases ON route_cases.case_id = cases.id").Where("route_cases.route_id = ?", value)
		}
		if err := query.Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		hydrateCases(items)
		c.JSON(200, items)
	}
}

func createCase(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Case
		if !decode(c, &item) {
			return
		}
		if err := validateCase(item); err != nil {
			fail(c, err)
			return
		}
		item.ID = newID("case")
		if err := prepareCase(&item); err != nil {
			fail(c, err)
			return
		}
		if err := state.db.Create(&item).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(201, item)
	}
}

func getCase(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Case
		if err := state.db.First(&item, "id = ?", c.Param("id")).Error; err != nil {
			missing(c)
			return
		}
		hydrateCase(&item)
		c.JSON(200, item)
	}
}

func updateCase(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Case
		if !decode(c, &item) {
			return
		}
		if err := validateCase(item); err != nil {
			fail(c, err)
			return
		}
		if err := prepareCase(&item); err != nil {
			fail(c, err)
			return
		}
		item.ID = c.Param("id")
		affectedRoutes, err := state.routesUsingCase(item.ID)
		if err != nil {
			fail(c, err)
			return
		}
		result := state.db.Model(&Case{}).Where("id = ?", item.ID).Updates(map[string]any{
			"name": item.Name, "response_status": item.ResponseStatus,
			"response_headers_json": item.ResponseHeadersJSON, "response_body": item.ResponseBody,
		})
		if result.Error != nil {
			fail(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			missing(c)
			return
		}
		if err := state.refreshRoutes(affectedRoutes); err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, item)
	}
}

func deleteCase(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		// Collect the affected routes before the bindings are gone, so the
		// in-memory table can be rebuilt afterwards.
		affectedRoutes, err := state.routesBoundToCase(id)
		if err != nil {
			fail(c, err)
			return
		}
		var deleted int64
		err = state.db.Transaction(func(tx *gorm.DB) error {
			result := tx.Delete(&Case{}, "id = ?", id)
			if result.Error != nil {
				return result.Error
			}
			deleted = result.RowsAffected
			if deleted == 0 {
				return nil
			}
			if err := tx.Model(&Route{}).Where("active_case_id = ?", id).Update("active_case_id", "").Error; err != nil {
				return err
			}
			if err := tx.Where("case_id = ?", id).Delete(&RouteCase{}).Error; err != nil {
				return err
			}
			return tx.Where("case_id = ?", id).Delete(&ScenarioBinding{}).Error
		})
		if err != nil {
			fail(c, err)
			return
		}
		if deleted == 0 {
			missing(c)
			return
		}
		if err := state.refreshRoutes(affectedRoutes); err != nil {
			fail(c, err)
			return
		}
		c.Status(204)
	}
}

func listScenarios(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []Scenario
		if err := state.db.Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, items)
	}
}

func createScenario(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Scenario
		if !decode(c, &item) {
			return
		}
		if strings.TrimSpace(item.Name) == "" {
			fail(c, errors.New("name is required"))
			return
		}
		item.ID = newID("scenario")
		if err := state.db.Create(&item).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(201, item)
	}
}

func updateScenario(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item Scenario
		if !decode(c, &item) {
			return
		}
		if strings.TrimSpace(item.Name) == "" {
			fail(c, errors.New("name is required"))
			return
		}
		item.ID = c.Param("id")
		result := state.db.Model(&Scenario{}).Where("id = ?", item.ID).Updates(map[string]any{
			"name": item.Name, "description": item.Description,
		})
		if result.Error != nil {
			fail(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			missing(c)
			return
		}
		c.JSON(200, item)
	}
}

func deleteScenario(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		if result := state.db.Delete(&Scenario{}, "id = ?", id); result.Error != nil {
			fail(c, result.Error)
			return
		} else if result.RowsAffected == 0 {
			missing(c)
			return
		}
		if err := state.db.Where("scenario_id = ?", id).Delete(&ScenarioBinding{}).Error; err != nil {
			fail(c, err)
			return
		}
		c.Status(204)
	}
}

func listBindings(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []ScenarioBinding
		if err := state.db.Where("scenario_id = ?", c.Param("id")).Find(&items).Error; err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, items)
	}
}

func replaceBindings(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var items []ScenarioBinding
		if !decode(c, &items) {
			return
		}
		id := c.Param("id")
		var count int64
		state.db.Model(&Scenario{}).Where("id = ?", id).Count(&count)
		if count == 0 {
			missing(c)
			return
		}
		seen := map[string]bool{}
		for index := range items {
			items[index].ScenarioID = id
			if seen[items[index].RouteID] {
				fail(c, errors.New("a scenario can bind each route only once"))
				return
			}
			seen[items[index].RouteID] = true
			state.db.Model(&Route{}).Where("id = ?", items[index].RouteID).Count(&count)
			if count == 0 {
				fail(c, errors.New("route not found"))
				return
			}
			state.db.Model(&RouteCase{}).Where("route_id = ? AND case_id = ?", items[index].RouteID, items[index].CaseID).Count(&count)
			if count == 0 {
				fail(c, errors.New("case is not bound to route"))
				return
			}
		}
		err := state.db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Where("scenario_id = ?", id).Delete(&ScenarioBinding{}).Error; err != nil {
				return err
			}
			if len(items) == 0 {
				return nil
			}
			return tx.Create(&items).Error
		})
		if err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, items)
	}
}

func activateScenario(state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var count int64
		state.db.Model(&Scenario{}).Where("id = ?", id).Count(&count)
		if count == 0 {
			missing(c)
			return
		}
		var bindings []ScenarioBinding
		if err := state.db.Where("scenario_id = ?", id).Find(&bindings).Error; err != nil {
			fail(c, err)
			return
		}
		err := state.db.Transaction(func(tx *gorm.DB) error {
			if err := tx.Model(&Route{}).Where("1 = 1").Update("active_case_id", "").Error; err != nil {
				return err
			}
			for _, binding := range bindings {
				if err := tx.Model(&Route{}).Where("id = ?", binding.RouteID).Updates(map[string]any{
					"active_case_id": binding.CaseID, "enabled": true,
				}).Error; err != nil {
					return err
				}
			}
			return nil
		})
		if err != nil {
			fail(c, err)
			return
		}
		if err := state.reload(); err != nil {
			fail(c, err)
			return
		}
		c.JSON(200, gin.H{"scenarioId": id, "bindings": bindings})
	}
}

func validateService(item Service, id string, state *store) error {
	if strings.TrimSpace(item.Name) == "" || strings.TrimSpace(item.Code) == "" || strings.TrimSpace(item.BaseURL) == "" {
		return errors.New("name, code and baseUrl are required")
	}
	if !codePattern.MatchString(item.Code) {
		return errors.New("code may contain only letters, numbers, hyphens and underscores")
	}
	parsed, err := url.Parse(item.BaseURL)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return errors.New("baseUrl must be an absolute URL")
	}
	var count int64
	state.db.Model(&Service{}).Where("code = ? AND id <> ?", item.Code, id).Count(&count)
	if count > 0 {
		return errors.New("service code already exists")
	}
	return nil
}

func validateRoute(item Route, id string, state *store) error {
	if item.ServiceID == "" || item.Name == "" || item.Path == "" || !strings.HasPrefix(item.Path, "/") {
		return errors.New("serviceId, name and path are required and path must start with /")
	}
	if item.Method == "" {
		return errors.New("method is required")
	}
	var count int64
	state.db.Model(&Service{}).Where("id = ?", item.ServiceID).Count(&count)
	if count == 0 {
		return errors.New("service not found")
	}
	state.db.Model(&Route{}).Where("service_id = ? AND method = ? AND path = ? AND id <> ?", item.ServiceID, strings.ToUpper(item.Method), item.Path, id).Count(&count)
	if count > 0 {
		return errors.New("route already exists")
	}
	if item.ActiveCaseID != "" {
		// A new route has no bindings yet, so the active case can only be
		// checked against bindings on update.
		if id == "" {
			return errors.New("activeCaseId must be bound to the route first")
		}
		state.db.Model(&RouteCase{}).Where("route_id = ? AND case_id = ?", id, item.ActiveCaseID).Count(&count)
		if count == 0 {
			return errors.New("activeCaseId is not bound to the route")
		}
	}
	return nil
}

func validateCase(item Case) error {
	if item.Name == "" {
		return errors.New("name is required")
	}
	if item.ResponseStatus < 100 || item.ResponseStatus > 599 {
		return errors.New("responseStatus must be between 100 and 599")
	}
	return nil
}

func decode(c *gin.Context, target any) bool {
	if err := c.ShouldBindJSON(target); err != nil {
		fail(c, errors.New("invalid JSON: "+err.Error()))
		return false
	}
	return true
}

func fail(c *gin.Context, err error) { c.JSON(400, gin.H{"error": err.Error()}) }
func missing(c *gin.Context)         { c.JSON(404, gin.H{"error": "not found"}) }

func getByID[T any](state *store) gin.HandlerFunc {
	return func(c *gin.Context) {
		var item T
		if err := state.db.First(&item, "id = ?", c.Param("id")).Error; err != nil {
			missing(c)
			return
		}
		if mockCase, ok := any(&item).(*Case); ok {
			hydrateCase(mockCase)
		}
		c.JSON(200, item)
	}
}
