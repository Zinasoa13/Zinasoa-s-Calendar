const { app, BrowserWindow, session, dialog } = require('electron');
const { autoUpdater } = require("electron-updater");
const path = require('path');

// This tells electron to watch the entire project folder
if (!app.isPackaged) {
    require("electron-reload")(__dirname, {
        electron: path.join(__dirname, "node_modules", ".bin", "electron")
    });
}

function createWindow() {
    const win = new BrowserWindow({
        width: 350,
        height: 500,
        resizable: false,
        frame: false,
        maximizable: false,
        fullscreenable: false,
        transparent: true,
        webPreferences: {
            contextIsolation: true,
        },
		icon: path.join(__dirname, "assets", "icon.ico"),
    });

    win.loadFile("index.html");
}

app.whenReady().then(() => {

    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        if (permission === "geolocation") {
            callback(true);
        } else {
            callback(false);
        }
    });

    createWindow();

    autoUpdater.checkForUpdatesAndNotify();

});

// =======================
// Auto Updater Events
// =======================

autoUpdater.on("checking-for-update", () => {
    console.log("Checking for updates...");
});

autoUpdater.on("update-available", () => {
    dialog.showMessageBox({
        type: "info",
        title: "Update Available",
        message: "A new version is being downloaded in the background."
    });
});

autoUpdater.on("update-not-available", () => {
    console.log("Application is up to date.");
});

autoUpdater.on("download-progress", (progress) => {
    console.log(`Download: ${progress.percent.toFixed(2)}%`);
});

autoUpdater.on("update-downloaded", async () => {

    const result = await dialog.showMessageBox({
        type: "question",
        buttons: ["Restart Now", "Later"],
        defaultId: 0,
        cancelId: 1,
        title: "Update Ready",
        message: "The update has been downloaded. Restart now to install it?"
    });

    if (result.response === 0) {
        autoUpdater.quitAndInstall();
    }

});

autoUpdater.on("error", (err) => {
    console.error("AutoUpdater Error:", err);
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});