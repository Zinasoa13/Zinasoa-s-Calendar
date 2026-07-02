// =============================================
// 1. FETCH-BASED VIEW ROUTER (self-contained)
// =============================================
class WidgetRouter {
    constructor(panelEl) {
        this.panel = panelEl;
        this.currentPage = 'calendar';

        // Cache for fetched HTML (avoid re-fetching)
        this.cache = {};

        // Reference to the inline calendar view (always kept in DOM)
        this.calendarView = document.getElementById('calendar-view');

        // Nav button map
        this.buttons = {
            calendar: document.getElementById('nav-btn-cal'),
            meteo:    document.getElementById('nav-btn-meteo'),
            theme:    document.getElementById('nav-btn-theme')
        };

        // View source paths (calendar is inline, others fetched)
        this.viewSources = {
            meteo: 'views/meteo.html',
            theme: 'views/theme.html'
        };

        this.init();
    }

    init() {
        Object.keys(this.buttons).forEach(key => {
            const btn = this.buttons[key];
            if (btn) {
                btn.addEventListener('click', () => this.navigateTo(key));
            }
        });
    }

    async navigateTo(pageKey) {
        if (pageKey === this.currentPage) return;

        // Update button active states
        Object.keys(this.buttons).forEach(key => {
            const btn = this.buttons[key];
            if (btn) {
                btn.classList.toggle('active', key === pageKey);
            }
        });

        // Deactivate current view (trigger exit transition)
        const currentViewEl = this.panel.querySelector('.view-page.active');
        if (currentViewEl) {
            currentViewEl.classList.remove('active');
        }

        // Small delay to let exit transition play before swapping
        await this.delay(80);

        // Remove any dynamically injected view (not the original calendar-view)
        const dynamicViews = this.panel.querySelectorAll('.view-page.dynamic-view');
        dynamicViews.forEach(el => el.remove());

        if (pageKey === 'calendar') {
            // Show inline calendar
            this.calendarView.classList.add('active');
        } else {
            // Fetch or use cached HTML
            const html = await this.fetchView(pageKey);

            // Create a wrapper div for the fetched content
            const wrapper = document.createElement('div');
            wrapper.classList.add('view-page', 'dynamic-view');
            wrapper.innerHTML = html;
            this.panel.appendChild(wrapper);

            // Force reflow to trigger CSS transition from initial state
            void wrapper.offsetWidth;
            wrapper.classList.add('active');

            // Bind interactive elements inside loaded view
            this.bindDynamicListeners(pageKey, wrapper);
        }

        // Hide the calendar view when on other pages
        if (pageKey !== 'calendar') {
            this.calendarView.classList.remove('active');
        }

        this.currentPage = pageKey;
    }

    async fetchView(key) {
        // Return cached content if available
        if (this.cache[key]) return this.cache[key];

        try {
            const response = await fetch(this.viewSources[key]);
            const html = await response.text();
            this.cache[key] = html;
            return html;
        } catch (err) {
            return `<div style="padding:12px;color:#ff7da1;font-size:0.8rem;">ERROR: Could not load ${key} view.</div>`;
        }
    }

    bindDynamicListeners(pageKey, wrapper) {
        if (pageKey === 'theme') {
            const options = wrapper.querySelectorAll('.theme-option');
            const savedTheme = localStorage.getItem('widget-theme') || 'pink';
            options.forEach(option => {
                const themeVal = option.getAttribute('data-theme');
                option.classList.toggle('active', themeVal === savedTheme);
                
                option.addEventListener('click', () => {
                    options.forEach(opt => opt.classList.remove('active'));
                    option.classList.add('active');
                    const newTheme = option.getAttribute('data-theme');
                    applyTheme(newTheme);
                    localStorage.setItem('widget-theme', newTheme);
                });
            });
        } else if (pageKey === 'meteo') {
            waitForElements(wrapper, ['#weather-region', '#weather-temp', '#weather-desc', '#weather-wind', '#weather-rain'])
                .then(() => {
                    fetchRealtimeWeather(wrapper);
                });
        }
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

function waitForElements(parent, selectors) {
    return new Promise((resolve) => {
        const check = () => {
             const allExist = selectors.every(sel => parent.querySelector(sel) !== null);
             if (allExist) {
                 resolve();
             } else {
                 requestAnimationFrame(check);
             }
        };
        check();
    });
}

function applyTheme(themeName) {
    document.body.classList.remove('theme-pink', 'theme-purple', 'theme-lilac', 'theme-melon');
    if (themeName === 'pink') {
        document.body.classList.add('theme-pink');
    } else if (themeName === 'purple' || themeName === 'lilac') {
        document.body.classList.add('theme-purple', 'theme-lilac');
    } else if (themeName === 'melon') {
        document.body.classList.add('theme-melon');
    } else {
        document.body.classList.add('theme-pink');
    }
}


// =============================================
// 2. DIGITAL CLOCK TICKER
// =============================================
let currentNavDate = new Date();
const todayDate = new Date();

function updateClock() {
    const now = new Date();
    const hours   = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    const timeEl = document.getElementById('lcd-time');
    if (timeEl) {
        timeEl.innerHTML = `${hours}<span class="colon-blink">:</span>${minutes}<span class="colon-blink">:</span>${seconds}`;
    }

    const dateEl = document.getElementById('lcd-date');
    if (dateEl) {
        const options = { weekday: 'long', month: 'short', day: '2-digit' };
        dateEl.textContent = now.toLocaleDateString('en-US', options).toUpperCase();
    }

    // If the system date rolls over, refresh the calendar
    if (
        now.getDate()     !== todayDate.getDate() ||
        now.getMonth()    !== todayDate.getMonth() ||
        now.getFullYear() !== todayDate.getFullYear()
    ) {
        todayDate.setTime(now.getTime());
        renderCalendar(currentNavDate);
    }
}


// =============================================
// 3. DYNAMIC CALENDAR RENDERER
// =============================================
function renderCalendar(displayDate) {
    const year  = displayDate.getFullYear();
    const month = displayDate.getMonth();

    const monthNames = [
        "JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE",
        "JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"
    ];

    const titleEl = document.getElementById('month-year-display');
    if (titleEl) titleEl.textContent = `${monthNames[month]} ${year}`;

    const container = document.getElementById('days-container');
    if (!container) return;
    container.innerHTML = '';

    const firstDayIdx  = new Date(year, month, 1).getDay();
    const lastDate     = new Date(year, month + 1, 0).getDate();
    const prevLastDate = new Date(year, month, 0).getDate();
    const totalCells   = 42;

    // Previous month offset days
    for (let i = firstDayIdx - 1; i >= 0; i--) {
        const d = document.createElement('div');
        d.classList.add('day-cell', 'other-month');
        d.textContent = prevLastDate - i;
        container.appendChild(d);
    }

    // Current month days
    for (let i = 1; i <= lastDate; i++) {
        const d = document.createElement('div');
        d.classList.add('day-cell');

        if (
            i === todayDate.getDate() &&
            month === todayDate.getMonth() &&
            year === todayDate.getFullYear()
        ) {
            d.classList.add('today');
            d.innerHTML = `<span class="date-num">${i}</span><span class="pixel-heart"></span>`;
        } else {
            d.textContent = i;
        }

        container.appendChild(d);
    }

    // Next month offset days
    const remaining = totalCells - (firstDayIdx + lastDate);
    for (let i = 1; i <= remaining; i++) {
        const d = document.createElement('div');
        d.classList.add('day-cell', 'other-month');
        d.textContent = i;
        container.appendChild(d);
    }
}


// =============================================
// 4. BOOTSTRAP
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    // Initial theme loading
    const savedTheme = localStorage.getItem('widget-theme') || 'pink';
    applyTheme(savedTheme);

    // Month arrow bindings
    const prevBtn = document.getElementById('prev-month-btn');
    const nextBtn = document.getElementById('next-month-btn');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            currentNavDate.setMonth(currentNavDate.getMonth() - 1);
            renderCalendar(currentNavDate);
        });
    }
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            currentNavDate.setMonth(currentNavDate.getMonth() + 1);
            renderCalendar(currentNavDate);
        });
    }

    // Start clock
    setInterval(updateClock, 1000);
    updateClock();

    // Initial calendar paint
    renderCalendar(currentNavDate);

    // Initialize fetch-based router
    const panel = document.getElementById('main-view-panel');
    if (panel) new WidgetRouter(panel);
});


async function fetchRealtimeWeather(wrapper) {
    // 1. Get the elements inside the newly appended page wrapper
    const regionEl = wrapper ? wrapper.querySelector('#weather-region') : null;
    const tempEl   = wrapper ? wrapper.querySelector('#weather-temp') : null;
    const descEl   = wrapper ? wrapper.querySelector('#weather-desc') : null;
    const windEl   = wrapper ? wrapper.querySelector('#weather-wind') : null;
    const rainEl   = wrapper ? wrapper.querySelector('#weather-rain') : null;

    try {
        if (!navigator.geolocation) {
            if (regionEl) regionEl.textContent = "NOT SUPPORTED";
            return;
        }

        // 2. Fetch system geolocation coordinates
        navigator.geolocation.getCurrentPosition(async (position) => {
            try {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;

                // 3. Fetch weather from Open-Meteo
                const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&forecast_days=1`;
                const weatherRes = await fetch(weatherUrl);
                if (!weatherRes.ok) throw new Error("Weather API request failed");
                const weatherData = await weatherRes.json();
                const current = weatherData?.current;

                // 4. Fetch human-readable city/region name from OpenStreetMap reverse geocoding
                const geoUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`;
                const geoRes = await fetch(geoUrl, { headers: { 'User-Agent': 'ZinasoaCalendarWidget' } });
                let regionName = "UNKNOWN REGION";
                if (geoRes.ok) {
                    const geoData = await geoRes.json();
                    if (geoData && geoData.address) {
                        regionName = geoData.address.city || geoData.address.town || geoData.address.village || "UNKNOWN REGION";
                    }
                }

                // 5. Interpret the WMO Weather Code into your pixel-text descriptions
                const weatherCodes = {
                    0: "CLEAR SKY", 1: "MAINLY CLEAR", 2: "PARTLY CLOUDY", 3: "OVERCAST",
                    45: "FOGGY", 51: "LIGHT DRIZZLE", 61: "LIGHT RAIN", 80: "RAIN SHOWERS"
                };
                const description = current ? (weatherCodes[current.weather_code] || "VARIABLE") : "VARIABLE";

                // 6. Update the DOM elements with live data if indeed they exist
                if (regionEl) regionEl.textContent = regionName.toUpperCase();
                if (current) {
                    if (tempEl) tempEl.textContent = `${Math.round(current.temperature_2m)}°C`;
                    if (descEl) descEl.textContent = description;
                    if (windEl) windEl.textContent = `${Math.round(current.wind_speed_10m)} KPH`;
                    if (rainEl) rainEl.textContent = `${current.precipitation > 0 ? 100 : 0}%`;
                }

            } catch (innerErr) {
                if (regionEl) regionEl.textContent = "FETCH ERROR";
                console.error("Error inner details:", innerErr);
            }
        }, (error) => {
            if (regionEl) regionEl.textContent = "PERM DENIED";
            console.error("Geolocation access error:", error);
        });
    } catch (err) {
        if (regionEl) regionEl.textContent = "FETCH ERROR";
        console.error("Error fetch details:", err);
    }
}