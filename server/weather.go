package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Weather & geocoding are fetched by the local server (more reliable than from the window).
var meteoBase = "https://api.open-meteo.com"

var netClient = &http.Client{Timeout: 12 * time.Second}

func getJSON(u string, out any) error {
	req, _ := http.NewRequest(http.MethodGet, u, nil)
	req.Header.Set("User-Agent", "Ritm-planner/1.3 (personal desktop app)")
	req.Header.Set("Accept-Language", "ru")
	resp, err := netClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 300))
		return fmt.Errorf("HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(out)
}

type Hour struct {
	Time string  `json:"time"`
	Temp float64 `json:"temp"`
	Code int     `json:"code"`
	Prob float64 `json:"prob"`
	Day  bool    `json:"day"`
}
type Weather struct {
	Source   string  `json:"source"`
	Temp     float64 `json:"temp"`
	Feels    float64 `json:"feels"`
	Humidity float64 `json:"humidity"`
	Precip   float64 `json:"precip"`
	Code     int     `json:"code"`
	Wind     float64 `json:"wind"`
	WindDir  float64 `json:"windDir"`
	Gusts    float64 `json:"gusts"`
	IsDay    bool    `json:"isDay"`
	Pressure float64 `json:"pressure"` // mm Hg
	Clouds   float64 `json:"clouds"`
	Max      float64 `json:"max"`
	Min      float64 `json:"min"`
	RainProb float64 `json:"rainProb"`
	Sunrise  string  `json:"sunrise"`
	Sunset   string  `json:"sunset"`
	TZ       string  `json:"tz"`
	UTCOff   int     `json:"utcOffset"`
	Hourly   []Hour  `json:"hourly"`
	Desc     string  `json:"desc,omitempty"`
}

func openMeteo(lat, lon float64) (*Weather, error) {
	u := fmt.Sprintf(meteoBase+"/v1/forecast?latitude=%.4f&longitude=%.4f"+
		"&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day,cloud_cover,pressure_msl"+
		"&hourly=temperature_2m,precipitation_probability,weather_code,is_day"+
		"&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max"+
		"&timezone=auto&forecast_days=2&wind_speed_unit=ms", lat, lon)
	var r struct {
		Timezone  string `json:"timezone"`
		UTCOffset int    `json:"utc_offset_seconds"`
		Current   struct {
			Time     string  `json:"time"`
			T        float64 `json:"temperature_2m"`
			Feels    float64 `json:"apparent_temperature"`
			Hum      float64 `json:"relative_humidity_2m"`
			Precip   float64 `json:"precipitation"`
			Code     int     `json:"weather_code"`
			Wind     float64 `json:"wind_speed_10m"`
			WindDir  float64 `json:"wind_direction_10m"`
			Gusts    float64 `json:"wind_gusts_10m"`
			IsDay    int     `json:"is_day"`
			Clouds   float64 `json:"cloud_cover"`
			Pressure float64 `json:"pressure_msl"`
		} `json:"current"`
		Hourly struct {
			Time  []string   `json:"time"`
			T     []float64  `json:"temperature_2m"`
			Prob  []*float64 `json:"precipitation_probability"`
			Code  []int      `json:"weather_code"`
			IsDay []int      `json:"is_day"`
		} `json:"hourly"`
		Daily struct {
			Sunrise []string   `json:"sunrise"`
			Sunset  []string   `json:"sunset"`
			Max     []float64  `json:"temperature_2m_max"`
			Min     []float64  `json:"temperature_2m_min"`
			Prob    []*float64 `json:"precipitation_probability_max"`
		} `json:"daily"`
	}
	if err := getJSON(u, &r); err != nil {
		return nil, err
	}
	c := r.Current
	w := &Weather{Source: "open-meteo.com", Temp: c.T, Feels: c.Feels, Humidity: c.Hum, Precip: c.Precip, Code: c.Code, Wind: c.Wind, WindDir: c.WindDir, Gusts: c.Gusts,
		IsDay: c.IsDay == 1, Clouds: c.Clouds, Pressure: math.Round(c.Pressure * 0.750062), TZ: r.Timezone, UTCOff: r.UTCOffset}
	if len(r.Daily.Max) > 0 {
		w.Max, w.Min = r.Daily.Max[0], r.Daily.Min[0]
		if r.Daily.Prob[0] != nil {
			w.RainProb = *r.Daily.Prob[0]
		}
		w.Sunrise, w.Sunset = hm(r.Daily.Sunrise[0]), hm(r.Daily.Sunset[0])
	}
	// next hours starting from the current local hour
	start := 0
	cur := c.Time
	if len(cur) >= 13 {
		cur = cur[:13]
	}
	for i, t := range r.Hourly.Time {
		if len(t) >= 13 && t[:13] >= cur {
			start = i
			break
		}
	}
	for i := start; i < len(r.Hourly.Time) && len(w.Hourly) < 8; i++ {
		h := Hour{Time: hm(r.Hourly.Time[i]), Temp: r.Hourly.T[i], Code: r.Hourly.Code[i], Day: i < len(r.Hourly.IsDay) && r.Hourly.IsDay[i] == 1}
		if i < len(r.Hourly.Prob) && r.Hourly.Prob[i] != nil {
			h.Prob = *r.Hourly.Prob[i]
		}
		w.Hourly = append(w.Hourly, h)
	}
	return w, nil
}

func hm(s string) string {
	if i := strings.Index(s, "T"); i >= 0 && len(s) >= i+6 {
		return s[i+1 : i+6]
	}
	return s
}

// fallback: wttr.in
func wttr(lat, lon float64) (*Weather, error) {
	// field names in wttr JSON
	raw := map[string]any{}
	if err := getJSON(fmt.Sprintf("https://wttr.in/%.4f,%.4f?format=j1&lang=ru", lat, lon), &raw); err != nil {
		return nil, err
	}
	f := func(m map[string]any, k string) float64 {
		s, _ := m[k].(string)
		v, _ := strconv.ParseFloat(s, 64)
		return v
	}
	cc, ok := raw["current_condition"].([]any)
	if !ok || len(cc) == 0 {
		return nil, fmt.Errorf("wttr: empty")
	}
	c := cc[0].(map[string]any)
	w := &Weather{Source: "wttr.in", Temp: f(c, "temp_C"), Feels: f(c, "FeelsLikeC"), Humidity: f(c, "humidity"), Precip: f(c, "precipMM"),
		Wind: math.Round(f(c, "windspeedKmph")/3.6*10) / 10, WindDir: f(c, "winddirDegree"), Pressure: math.Round(f(c, "pressure") * 0.750062), Clouds: f(c, "cloudcover"),
		Code: wwoToWMO(int(f(c, "weatherCode"))), IsDay: true}
	if lr, ok := c["lang_ru"].([]any); ok && len(lr) > 0 {
		if m, ok := lr[0].(map[string]any); ok {
			w.Desc, _ = m["value"].(string)
		}
	}
	if ws, ok := raw["weather"].([]any); ok && len(ws) > 0 {
		d := ws[0].(map[string]any)
		w.Max, w.Min = f(d, "maxtempC"), f(d, "mintempC")
		if hs, ok := d["hourly"].([]any); ok {
			for _, x := range hs {
				h := x.(map[string]any)
				t := int(f(h, "time")) / 100
				p := f(h, "chanceofrain")
				if p > w.RainProb {
					w.RainProb = p
				}
				w.Hourly = append(w.Hourly, Hour{Time: fmt.Sprintf("%02d:00", t), Temp: f(h, "tempC"), Code: wwoToWMO(int(f(h, "weatherCode"))), Prob: p, Day: t >= 7 && t <= 19})
			}
		}
	}
	return w, nil
}

func wwoToWMO(c int) int {
	switch {
	case c == 113:
		return 0
	case c == 116:
		return 2
	case c == 119 || c == 122:
		return 3
	case c == 143 || c == 248 || c == 260:
		return 45
	case c == 200 || c >= 386 && c <= 395:
		return 95
	case c == 227 || c == 230 || c >= 323 && c <= 338 || c == 368 || c == 371:
		return 73
	case c >= 176 && c <= 185 || c >= 263 && c <= 284:
		return 51
	case c >= 293 && c <= 314 || c == 353 || c == 356 || c == 359:
		return 63
	default:
		return 3
	}
}

var wcache = struct {
	sync.Mutex
	m map[string]struct {
		w  *Weather
		at time.Time
	}
}{m: map[string]struct {
	w  *Weather
	at time.Time
}{}}

type Place struct {
	Name    string  `json:"name"`
	Admin   string  `json:"admin,omitempty"`
	Country string  `json:"country,omitempty"`
	Lat     float64 `json:"lat"`
	Lon     float64 `json:"lon"`
}

func searchPlaces(q string) ([]Place, error) {
	var r struct {
		Results []struct {
			Name      string  `json:"name"`
			Admin1    string  `json:"admin1"`
			Country   string  `json:"country"`
			Latitude  float64 `json:"latitude"`
			Longitude float64 `json:"longitude"`
		} `json:"results"`
	}
	err := getJSON("https://geocoding-api.open-meteo.com/v1/search?count=10&language=ru&format=json&name="+url.QueryEscape(q), &r)
	if err == nil {
		out := []Place{}
		for _, x := range r.Results {
			out = append(out, Place{x.Name, x.Admin1, x.Country, x.Latitude, x.Longitude})
		}
		return out, nil
	}
	log.Println("geocode open-meteo:", err)
	// fallback: OpenStreetMap
	var n []struct {
		Lat, Lon string
		Name     string `json:"name"`
		Display  string `json:"display_name"`
		Addr     struct {
			State, Country string
		} `json:"address"`
	}
	if err2 := getJSON("https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=8&accept-language=ru&featureType=city&q="+url.QueryEscape(q), &n); err2 != nil {
		return nil, err
	}
	out := []Place{}
	for _, x := range n {
		la, _ := strconv.ParseFloat(x.Lat, 64)
		lo, _ := strconv.ParseFloat(x.Lon, 64)
		name := x.Name
		if name == "" {
			name = strings.Split(x.Display, ",")[0]
		}
		out = append(out, Place{name, x.Addr.State, x.Addr.Country, la, lo})
	}
	return out, nil
}

func ipPlace() (*Place, error) {
	var a struct {
		Status, City, RegionName, Country string
		Lat, Lon                          float64
	}
	if err := getJSON("http://ip-api.com/json/?lang=ru", &a); err == nil && a.Status == "success" {
		return &Place{a.City, a.RegionName, a.Country, a.Lat, a.Lon}, nil
	} else if err != nil {
		log.Println("ip-api:", err)
	}
	var b struct {
		Success   bool
		City      string
		Region    string
		Country   string
		Latitude  float64
		Longitude float64
	}
	if err := getJSON("https://ipwho.is/?lang=ru", &b); err == nil && b.Success {
		return &Place{b.City, b.Region, b.Country, b.Latitude, b.Longitude}, nil
	} else if err != nil {
		log.Println("ipwho:", err)
	}
	var c struct {
		City, Region, Country string
		Latitude, Longitude   string
	}
	if err := getJSON("https://get.geojs.io/v1/ip/geo.json", &c); err == nil {
		la, _ := strconv.ParseFloat(c.Latitude, 64)
		lo, _ := strconv.ParseFloat(c.Longitude, 64)
		if la != 0 {
			return &Place{c.City, c.Region, c.Country, la, lo}, nil
		}
	} else {
		log.Println("geojs:", err)
	}
	return nil, fmt.Errorf("не удалось определить местоположение")
}

func reversePlace(lat, lon float64) string {
	var r struct {
		Address struct {
			City, Town, Village, State string
		} `json:"address"`
	}
	if err := getJSON(fmt.Sprintf("https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=ru&lat=%.5f&lon=%.5f", lat, lon), &r); err != nil {
		log.Println("reverse:", err)
		return ""
	}
	for _, s := range []string{r.Address.City, r.Address.Town, r.Address.Village, r.Address.State} {
		if s != "" {
			return s
		}
	}
	return ""
}

func jsonErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func weatherHandlers(mux *http.ServeMux) {
	mux.HandleFunc("/api/weather", func(w http.ResponseWriter, r *http.Request) {
		lat, err1 := strconv.ParseFloat(r.URL.Query().Get("lat"), 64)
		lon, err2 := strconv.ParseFloat(r.URL.Query().Get("lon"), 64)
		if err1 != nil || err2 != nil {
			jsonErr(w, 400, "нет координат")
			return
		}
		key := fmt.Sprintf("%.2f,%.2f", lat, lon)
		wcache.Lock()
		c, ok := wcache.m[key]
		wcache.Unlock()
		if ok && time.Since(c.at) < 10*time.Minute {
			writeJSON(w, c.w)
			return
		}
		res, err := openMeteo(lat, lon)
		if err != nil {
			log.Println("weather open-meteo:", err)
			res, err = wttr(lat, lon)
			if err != nil {
				log.Println("weather wttr:", err)
				jsonErr(w, 502, "Сервисы погоды недоступны: "+err.Error())
				return
			}
		}
		wcache.Lock()
		wcache.m[key] = struct {
			w  *Weather
			at time.Time
		}{res, time.Now()}
		wcache.Unlock()
		writeJSON(w, res)
	})
	mux.HandleFunc("/api/geo/search", func(w http.ResponseWriter, r *http.Request) {
		q := strings.TrimSpace(r.URL.Query().Get("q"))
		if len([]rune(q)) < 2 {
			writeJSON(w, []Place{})
			return
		}
		res, err := searchPlaces(q)
		if err != nil {
			jsonErr(w, 502, "Поиск городов недоступен: "+err.Error())
			return
		}
		writeJSON(w, res)
	})
	mux.HandleFunc("/api/geo/ip", func(w http.ResponseWriter, r *http.Request) {
		p, err := ipPlace()
		if err != nil {
			jsonErr(w, 502, err.Error())
			return
		}
		writeJSON(w, p)
	})
	mux.HandleFunc("/api/geo/reverse", func(w http.ResponseWriter, r *http.Request) {
		lat, _ := strconv.ParseFloat(r.URL.Query().Get("lat"), 64)
		lon, _ := strconv.ParseFloat(r.URL.Query().Get("lon"), 64)
		writeJSON(w, map[string]string{"name": reversePlace(lat, lon)})
	})
}
