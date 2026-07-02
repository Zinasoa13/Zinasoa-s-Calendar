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
            theme:    document.getElementById('nav-btn-theme'),
            profile:  document.getElementById('nav-btn-profile')
        };

        // View source paths (calendar is inline, others fetched)
        this.viewSources = {
            meteo: 'views/meteo.html',
            theme: 'views/theme.html',
            profile: 'views/profile.html'
        };

        this.init();

        // First-run setup flow
        const name = localStorage.getItem('userName');
        if (!name) {
            const navBar = document.getElementById('nav-bar');
            if (navBar) navBar.classList.add('nav-locked');

            // Force button active states correctly on load
            Object.keys(this.buttons).forEach(key => {
                const btn = this.buttons[key];
                if (btn) {
                    btn.classList.toggle('active', key === 'profile');
                }
            });

            this.navigateTo('profile');
        }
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
            waitForElements(wrapper, ['#weather-region', '#sun-rise', '#sun-set', '#hourly-list'])
                .then(() => {
                    fetchRealtimeWeather(wrapper);
                });
        } else if (pageKey === 'profile') {
            const input = wrapper.querySelector('#username-input');
            const saveBtn = wrapper.querySelector('#save-profile-btn');
            const feedback = wrapper.querySelector('#profile-save-feedback');

            if (input) {
                const savedName = localStorage.getItem('userName');
                input.value = savedName || '';
            }

            if (saveBtn) {
                saveBtn.addEventListener('click', async () => {
                    const newName = input ? input.value.trim().toUpperCase() : '';
                    if (!newName) return; // Name is required in first-run flow
                    
                    localStorage.setItem('userName', newName);
                    updateHeaderName(newName);

                    // Unlock navigation
                    const navBar = document.getElementById('nav-bar');
                    if (navBar) navBar.classList.remove('nav-locked');

                    if (feedback) {
                        feedback.classList.remove('hidden');
                        saveBtn.style.transform = 'scale(0.95)';
                        setTimeout(() => {
                            saveBtn.style.transform = '';
                        }, 100);
                        
                        setTimeout(() => {
                            feedback.classList.add('hidden');
                            this.navigateTo('calendar');
                        }, 1500);
                    } else {
                        this.navigateTo('calendar');
                    }
                });
            }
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


function updateHeaderName(name) {
    const headerTitleEl = document.querySelector('.header-title');
    if (headerTitleEl) {
        const displayName = (name || 'USER').trim().toUpperCase();
        headerTitleEl.textContent = `${displayName}'S CALENDAR`;
    }
}

// =============================================
// 4. BOOTSTRAP
// =============================================
document.addEventListener('DOMContentLoaded', () => {
    // Load initial header title name
    const name = localStorage.getItem('userName');
    updateHeaderName(name || 'USER');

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
    // Get container and reset animation state
    const container = wrapper ? wrapper.querySelector('.meteo-container') : null;
    if (container) container.classList.remove('is-loaded');

    // 1. Get the elements inside the newly appended page wrapper
    const regionEl = wrapper ? wrapper.querySelector('#weather-region') : null;
    const riseEl   = wrapper ? wrapper.querySelector('#sun-rise') : null;
    const setEl    = wrapper ? wrapper.querySelector('#sun-set') : null;
    const hourlyListEl = wrapper ? wrapper.querySelector('#hourly-list') : null;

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

                // 3. Fetch weather from Open-Meteo with daily (sunrise, sunset) and hourly (temp, weather code)
                const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,weather_code&daily=sunrise,sunset&forecast_days=1&timezone=auto`;
                const weatherRes = await fetch(weatherUrl);
                if (!weatherRes.ok) throw new Error("Weather API request failed");
                const weatherData = await weatherRes.json();
                
                const daily = weatherData?.daily;
                const hourly = weatherData?.hourly;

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

                // Update region
                if (regionEl) regionEl.textContent = regionName.toUpperCase();

                // 5. Update Sunrise/Sunset
                if (daily && daily.sunrise && daily.sunset) {
                    if (riseEl) riseEl.textContent = formatTimeISO(daily.sunrise[0]);
                    if (setEl) setEl.textContent = formatTimeISO(daily.sunset[0]);
                }

                // 6. Update Hourly 24 hours listing
                if (hourlyListEl) {
                    hourlyListEl.innerHTML = '';
                    if (hourly && hourly.time && hourly.temperature_2m && hourly.weather_code) {
                        const count = Math.min(24, hourly.time.length);
                        for (let i = 0; i < count; i++) {
                            const timeStr = hourly.time[i];
                            const tempVal = hourly.temperature_2m[i];
                            const codeVal = hourly.weather_code[i];

                            const formattedTime = formatTimeISO(timeStr);
                            const weatherIcon = getWeatherIcon(codeVal);

                            const card = document.createElement('div');
                            card.classList.add('hourly-card');
                            card.innerHTML = `
                                <span class="hourly-time">${formattedTime}</span>
                                <span class="hourly-icon-box">${weatherIcon}</span>
                                <span class="hourly-temp">${Math.round(tempVal)}°C</span>
                            `;
                            hourlyListEl.appendChild(card);
                        }
                    }
                }

                // Trigger bouncy fade-and-slide entry animations
                if (container) {
                    container.classList.add('is-loaded');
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

function getWeatherIcon(code) {
    if (code === 0) return '☀️'; // Clear sky
    if (code >= 1 && code <= 3) return '⛅'; // Mainly clear, partly cloudy, overcast
    if (code === 45 || code === 48) return '🌫️'; // Fog
    if (code >= 51 && code <= 55) return '🌦️'; // Drizzle
    if (code >= 61 && code <= 67) return '🌧️'; // Rain
    if (code >= 71 && code <= 77) return '❄️'; // Snow
    if (code >= 80 && code <= 82) return '🌧️'; // Rain showers
    if (code >= 95 && code <= 99) return '⛈️'; // Thunderstorm
    return '⛅'; // Default variable
}

function formatTimeISO(isoString) {
    if (!isoString) return '--:--';
    const index = isoString.indexOf('T');
    if (index !== -1) {
        return isoString.substring(index + 1); // e.g. "05:35"
    }
    return '--:--';
}