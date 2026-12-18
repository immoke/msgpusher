package controller

import (
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"msgpusher/common"
	"msgpusher/model"
)

func listOptions(c *gin.Context) model.ListOptions {
	size, _ := strconv.Atoi(c.Query("page_size"))
	switch size {
	case 10, 20, 30, 50, 100, 300, 500:
	default:
		size = common.ItemsPerPage
	}
	page, err := strconv.Atoi(c.Query("p"))
	if err != nil || page < 0 || page > math.MaxInt/size {
		page = 0
	}
	return model.ListOptions{
		Keyword: strings.TrimSpace(c.Query("keyword")),
		Offset:  page * size,
		Limit:   size,
		Sort:    c.Query("sort"),
		Desc:    c.Query("order") != "asc",
	}
}

func listResponse(c *gin.Context, items interface{}, total int64, err error) {
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": items, "total": total})
}
