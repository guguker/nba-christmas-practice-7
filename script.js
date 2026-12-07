const gameList = document.querySelector("#game-list");
const gamesStatus = document.querySelector("#games-status");
const gameCard = document.querySelector("#game");
const weatherStatus = document.querySelector("#weather-status");
const weatherResult = document.querySelector("#weather-result");
const retryButton = document.querySelector("#retry-weather");

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeZone: "UTC"
});
const numberFormat = new Intl.NumberFormat("ru-RU");

let selectedGame;
let latestRequest = 0;

async function fetchJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
}

async function loadGames() {
    try {
        const games = await fetchJSON("./data.json");
        if (!Array.isArray(games) || games.length === 0) throw new Error("Пустой список");

        for (const game of games) {
            const row = document.createElement("li");
            const button = document.createElement("button");
            const city = document.createElement("strong");
            const teams = document.createElement("small");
            button.type = "button";
            button.value = game.station;
            city.textContent = game.city;
            teams.textContent = game.homeCode + " — " + game.awayCode + " · " + game.date.slice(0, 4);
            button.append(city, teams);
            button.onclick = () => showGame(game);
            row.append(button);
            gameList.append(row);
        }
        gamesStatus.hidden = true;
        showGame(games[0]);
    } catch (error) {
        const hint = location.protocol === "file:"
            ? " Открой страницу через Live Server."
            : " Обнови страницу и попробуй ещё раз.";
        gamesStatus.textContent = "Ошибка: не удалось загрузить data.json." + hint;
    }
}

function showGame(game) {
    selectedGame = game;
    for (const button of gameList.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", button.value === game.station);
    }

    document.querySelector("#game-city").textContent = game.city;
    document.querySelector("#game-place").textContent =
        dateFormat.format(new Date(game.date)) + " · " + game.arena;
    document.querySelector("#home-team").textContent = game.home;
    document.querySelector("#away-team").textContent = game.away;
    document.querySelector("#home-score").textContent = game.homePoints;
    document.querySelector("#away-score").textContent = game.awayPoints;
    document.querySelector("#game-note").textContent = game.note;
    document.querySelector("#game-source").href = game.source;
    gameCard.hidden = false;
    loadWeather(game);
}

// NOAA отдаёт снег в миллиметрах, а признак T означает следы снега.
function formatSnow(value, attributes) {
    if (attributes?.startsWith("T,")) return "Следы снега";
    if (value === undefined) return "Нет данных";
    return numberFormat.format(Number(value) / 10) + " см";
}

function snowCaption(weather) {
    if (Number(weather.SNOW) > 0) return "Свежий снег прямо 25 декабря.";
    if (Number(weather.SNWD) > 0) return "На станции лежал снег.";
    if (weather.SNOW_ATTRIBUTES?.startsWith("T,") || weather.SNWD_ATTRIBUTES?.startsWith("T,")) {
        return "Станция отметила следы снега.";
    }
    if (weather.SNOW === undefined || weather.SNWD === undefined) {
        return "В сводке станции есть пропуски по снегу.";
    }
    return "На станции снега не зафиксировали.";
}

async function loadWeather(game) {
    const request = ++latestRequest;
    weatherStatus.textContent = "Загрузка…";
    weatherResult.hidden = true;
    retryButton.hidden = true;

    try {
        const params = new URLSearchParams({
            dataset: "daily-summaries",
            stations: game.station,
            startDate: game.date,
            endDate: game.date,
            dataTypes: "TMIN,TMAX,SNOW,SNWD",
            units: "metric",
            format: "json",
            includeAttributes: "true"
        });
        const [weather] = await fetchJSON("https://www.ncei.noaa.gov/access/services/data/v1?" + params);
        if (!weather) throw new Error("Сводка не найдена");

        // Если матч уже сменили, старый ответ пропускаем.
        if (request !== latestRequest) return;
        const min = numberFormat.format(Number(weather.TMIN));
        const max = numberFormat.format(Number(weather.TMAX));
        const temperature = weather.TMIN === undefined || weather.TMAX === undefined
            ? "Нет данных"
            : min + "… " + max + " °C";
        document.querySelector("#weather-temp").textContent = temperature;
        document.querySelector("#weather-snow").textContent = formatSnow(weather.SNOW, weather.SNOW_ATTRIBUTES);
        document.querySelector("#weather-depth").textContent = formatSnow(weather.SNWD, weather.SNWD_ATTRIBUTES);
        document.querySelector("#weather-caption").textContent = snowCaption(weather);
        const station = document.querySelector("#weather-station");
        station.textContent = game.stationLabel;
        station.href = "https://www.ncei.noaa.gov/cdo-web/datasets/GHCND/stations/GHCND%3A" + game.station + "/detail";
        weatherStatus.textContent = "";
        weatherResult.hidden = false;
    } catch (error) {
        if (request !== latestRequest) return;
        weatherStatus.textContent = "Ошибка: не удалось загрузить сводку NOAA.";
        retryButton.hidden = false;
    }
}

retryButton.onclick = () => loadWeather(selectedGame);
loadGames();
