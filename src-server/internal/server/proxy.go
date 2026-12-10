package server

import (
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// sharedTransport pools upstream connections for all services. Building a
// Transport per request, as before, disables keep-alive and leaves idle
// connections to be collected.
var sharedTransport = &http.Transport{
	Proxy:                 http.ProxyFromEnvironment,
	DialContext:           (&net.Dialer{Timeout: 10 * time.Second}).DialContext,
	MaxIdleConns:          100,
	MaxIdleConnsPerHost:   32,
	IdleConnTimeout:       90 * time.Second,
	TLSHandshakeTimeout:   10 * time.Second,
	ExpectContinueTimeout: time.Second,
	ResponseHeaderTimeout: 30 * time.Second,
	ForceAttemptHTTP2:     true,
}

// proxyRequest serves a mock from the in-memory route table or forwards the
// request to the service's upstream. It returns false when the first path
// segment is not a known service code, so the static fallback applies.
func proxyRequest(c *gin.Context, state *store) bool {
	request := c.Request
	code, remainder, ok := splitServicePath(request.URL.Path)
	if !ok {
		return false
	}
	code = strings.ToLower(code)

	table := state.routes.Load()
	key := routeKey{method: strings.ToUpper(request.Method), code: code, path: remainder}
	if record := table.find(key, request.URL.RawQuery); record != nil {
		writeMock(c, record.mock)
		return true
	}

	service, ok := table.services[code]
	if !ok {
		return false
	}
	if service.proxy == nil {
		c.JSON(502, gin.H{"error": "invalid upstream URL"})
		return true
	}
	service.proxy.ServeHTTP(c.Writer, request)
	return true
}

func writeMock(c *gin.Context, entry *mockEntry) {
	for key, value := range entry.headers {
		c.Header(key, value)
	}
	c.Status(entry.status)
	_, _ = io.WriteString(c.Writer, entry.body)
}

// splitServicePath splits "/user/api/list" into the service code "user" and
// the remainder "/api/list". Paths that only name a service ("/user") are
// not proxied, matching the previous behaviour.
func splitServicePath(requestPath string) (code, remainder string, ok bool) {
	if len(requestPath) < 2 || requestPath[0] != '/' {
		return "", "", false
	}
	index := strings.IndexByte(requestPath[1:], '/')
	if index < 0 {
		return "", "", false
	}
	return requestPath[1 : 1+index], requestPath[1+index:], true
}

// newReverseProxy builds the forwarding handler for one service. The request
// path carries the service code as its first segment, which must be stripped
// before joining with the upstream base path.
func newReverseProxy(target *url.URL, transport http.RoundTripper) *httputil.ReverseProxy {
	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.Transport = transport
	proxy.Director = func(request *http.Request) {
		_, remainder, _ := splitServicePath(request.URL.Path)
		request.URL.Scheme = target.Scheme
		request.URL.Host = target.Host
		request.URL.Path = path.Join("/", target.Path, remainder)
		request.Host = target.Host
	}
	proxy.ErrorHandler = func(writer http.ResponseWriter, _ *http.Request, requestErr error) {
		http.Error(writer, "upstream request failed: "+requestErr.Error(), http.StatusBadGateway)
	}
	return proxy
}
