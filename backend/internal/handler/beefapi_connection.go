package handler

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"infinite-canvas/backend/internal/app"
	"infinite-canvas/backend/internal/beefapi"

	"github.com/gin-gonic/gin"
)

func RegisterBeefAPIConnectionRoutes(r *gin.RouterGroup, svc *app.Service) {
	accountRead := func(topups bool) gin.HandlerFunc {
		return func(c *gin.Context) {
			if _, err := workspaceForLocalRequest(c, svc); err != nil {
				fail(c, http.StatusUnauthorized, err)
				return
			}
			c.Header("Cache-Control", "no-store")
			if !enforceRateLimit(c, "beefapi-account", 30, time.Minute) {
				return
			}
			connection, err := requestBeefAPI(c, svc)
			if err != nil {
				failService(c, err)
				return
			}
			var result any
			if topups {
				result, err = connection.TopUpHistory(c.Request.Context())
			} else {
				result, err = connection.AccountOverview(c.Request.Context())
			}
			if err != nil {
				failService(c, app.BadAuthRequest(err.Error()))
				return
			}
			ok(c, result)
		}
	}
	r.GET("/beefapi/account", accountRead(false))
	r.GET("/beefapi/topups", accountRead(true))
	r.GET("/beefapi/invitations", func(c *gin.Context) {
		c.Header("Cache-Control", "private, no-store")
		if !trustedDesktopUI(c) || c.GetHeader("X-Beeftv-Client") != "" {
			fail(c, http.StatusForbidden, errors.New("请在客户端个人中心查看邀请信息"))
			return
		}
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		if !enforceRateLimit(c, "beefapi-invitations", 30, time.Minute) {
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
		result, err := connection.Invitations(c.Request.Context(), page, c.Query("status"))
		if err != nil {
			failService(c, app.BadAuthRequest(err.Error()))
			return
		}
		ok(c, result)
	})
	r.POST("/beefapi/checkout", func(c *gin.Context) {
		c.Header("Cache-Control", "private, no-store")
		if !trustedDesktopUI(c) || c.GetHeader("X-Beeftv-Client") != "" {
			fail(c, http.StatusForbidden, errors.New("请在千寻聚合客户端内充值"))
			return
		}
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		if !enforceRateLimit(c, "beefapi-checkout", 30, time.Minute) {
			return
		}
		var input beefapi.CheckoutRequest
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
		if c.ContentType() != "application/json" || c.ShouldBindJSON(&input) != nil {
			fail(c, http.StatusBadRequest, errors.New("充值请求格式不正确"))
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		result, err := connection.Checkout(c.Request.Context(), input)
		if err != nil {
			failService(c, app.BadAuthRequest(err.Error()))
			return
		}
		ok(c, result)
	})
	r.POST("/beefapi/connection/open-account", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		var input struct {
			Page string `json:"page"`
		}
		if err := c.ShouldBindJSON(&input); err != nil {
			fail(c, http.StatusBadRequest, err)
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		if err := connection.OpenAccountPage(input.Page); err != nil {
			fail(c, http.StatusBadRequest, err)
			return
		}
		ok(c, gin.H{"opened": true})
	})
	r.POST("/beefapi/connection/models", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		if !enforceRateLimit(c, "beefapi-models", 30, time.Minute) {
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		models, err := connection.RefreshCatalog(c.Request.Context())
		if err != nil {
			failService(c, app.BadAuthRequest(err.Error()))
			return
		}
		ok(c, gin.H{"models": models})
	})
	r.GET("/beefapi/connection", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, connection.Status())
	})
	r.POST("/beefapi/connection/start", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		if !enforceRateLimit(c, "beefapi-start", 10, time.Minute) {
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		summary, err := connection.Start(c.Request.Context())
		if err != nil && summary.State == "" {
			failService(c, app.BadAuthRequest(err.Error()))
			return
		}
		ok(c, summary)
	})
	r.POST("/beefapi/connection/cancel", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		summary, err := connection.Cancel(c.Request.Context())
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, summary)
	})
	r.POST("/beefapi/connection/disconnect", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		summary, err := connection.Disconnect(c.Request.Context())
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, summary)
	})
	r.POST("/beefapi/connection/open-wallet", func(c *gin.Context) {
		if _, err := workspaceForLocalRequest(c, svc); err != nil {
			fail(c, http.StatusUnauthorized, err)
			return
		}
		connection, err := requestBeefAPI(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		if err := connection.OpenWallet(); err != nil {
			failService(c, err)
			return
		}
		ok(c, gin.H{"opened": true})
	})
}

func requestBeefAPI(c *gin.Context, svc *app.Service) (*beefapi.Service, error) {
	if dependencies, ok := runtimeDependencies(c); ok && dependencies.BeefAPI != nil {
		return dependencies.BeefAPI, nil
	}
	if svc != nil {
		if connection := svc.BeefAPI(); connection != nil {
			return connection, nil
		}
	}
	return nil, errors.New("企业连接服务尚未初始化")
}
